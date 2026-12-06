"""Controlled browser workloads; run in a network-isolated browser page."""

import argparse
import re
import json
import hashlib
import subprocess
import os
import platform
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


def fixture_sources():
    # The built standalone bundle contains the actual core; optional Canvas is
    # linked from the same checkout. No external navigation or asset fetches.
    core = (ROOT / "dist/packanimator.browser.js").read_text()
    core = re.sub(r"^export \{[^}]*\};\s*$", "", core, flags=re.M)

    def inline(path):
        text = (ROOT / path).read_text()
        text = re.sub(r'^import\s+(?:[^;]*?from\s+)?[\'"][^\'"]+[\'"];\s*', "", text, flags=re.M)
        return re.sub(r"^export ", "", text, flags=re.M)

    source = "\n".join(
        [
            core,
            inline("src/canvas-renderer.js"),
            inline("benchmarks/metrics.js"),
            inline("benchmarks/fixture.js"),
        ]
    )
    html = re.sub(r"<script\b[^>]*>\s*</script>", "", (ROOT / "benchmarks/index.html").read_text())
    return html, source


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--quick", action="store_true", help="One smoke trial, not a published benchmark"
    )
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--vendor", type=Path, help="Directory containing isolated comparator bundles"
    )
    parser.add_argument("--vendor-metadata", type=Path)
    parser.add_argument("--browser", choices=["chromium", "firefox", "webkit"], default="chromium")
    parser.add_argument("--headed", action="store_true")
    parser.add_argument(
        "--lifecycle",
        action="store_true",
        help="Run two 100-cycle cleanup batches and Chromium heap/DOM counter checks only",
    )
    args = parser.parse_args()
    if bool(args.vendor) != bool(args.vendor_metadata):
        parser.error("--vendor and --vendor-metadata must be supplied together")
    html, source = fixture_sources()
    try:
        revision = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
        ).strip()
        dirty = bool(
            subprocess.check_output(
                ["git", "status", "--porcelain"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
            ).strip()
        )
    except (OSError, subprocess.CalledProcessError):
        revision = None
        dirty = None
    report = {
        "schema": 1,
        "sourceMode": "built standalone bundle plus optional Canvas source",
        "gitHead": revision,
        "gitDirty": dirty,
        "fixtureSha256": hashlib.sha256(source.encode()).hexdigest(),
        "quick": args.quick,
        "lifecycleOnly": args.lifecycle,
        "version": json.loads((ROOT / "package.json").read_text())["version"],
        "platform": platform.platform(),
        "machine": platform.machine(),
        "cpuCount": os.cpu_count(),
        "browser": args.browser,
        "headless": not args.headed,
        "viewport": {"width": 1600, "height": 1400},
        "vendors": json.loads(args.vendor_metadata.read_text()) if args.vendor_metadata else {},
        "results": [],
    }
    try:
        with sync_playwright() as pw:
            options = {"headless": not args.headed}
            executable = os.environ.get("CHROMIUM_PATH") or shutil.which("chromium")
            if args.browser == "chromium" and executable:
                options.update(executable_path=executable, args=["--no-sandbox"])
            browser = getattr(pw, args.browser).launch(**options)
            report["browserVersion"] = browser.version
            context = browser.new_context(
                viewport=report["viewport"], reduced_motion="no-preference", device_scale_factor=1
            )
            # No live network requests from any benchmarked code.
            context.route("**/*", lambda route: route.abort())
            engines = ["PackAnimator Timeline", "Native WAAPI"] + (
                ["GSAP", "Anime.js", "Motion"] if args.vendor else []
            )
            counts = [32, 128] if args.quick else [32, 128, 512]
            pack_counts = [1, 4, 8]
            cases = [
                ("transform", [engine, count, 500 if args.quick else 1500])
                for count in counts
                for engine in engines
            ]
            cases += [
                ("packs", [backend, count, 48, 1 if args.quick else 2])
                for count in pack_counts
                for backend in ["SVG", "Canvas"]
            ]
            if args.lifecycle:
                cases = [("lifecycle", [backend, 100]) for backend in ["SVG", "Canvas"]]
            for trial in range(1 if args.quick or args.lifecycle else 3):
                ordered = cases[trial % len(cases) :] + cases[: trial % len(cases)]
                for workload, params in ordered:
                    page = context.new_page()
                    errors = []
                    page.on("pageerror", lambda error: errors.append(str(error)))
                    try:
                        page.set_content(html)
                        page.add_script_tag(content=source)
                        page.wait_for_function("window.packBenchmark?.ready", timeout=5000)
                        names = {"GSAP": "gsap", "Anime.js": "anime", "Motion": "motion"}
                        if args.vendor and workload == "transform" and params[0] in names:
                            page.add_script_tag(
                                path=str(args.vendor / (names[params[0]] + ".bundle.js"))
                            )
                        report["userAgent"] = page.evaluate("navigator.userAgent")
                        # An identical warm-up is discarded except in smoke and isolated lifecycle modes.
                        if not args.quick and not args.lifecycle:
                            page.evaluate(
                                "async ([method, params]) => window.packBenchmark.run(method, params)",
                                [workload, params],
                            )
                        cdp = (
                            context.new_cdp_session(page)
                            if args.lifecycle and args.browser == "chromium"
                            else None
                        )

                        def memory():
                            if cdp is None:
                                return None
                            cdp.send("HeapProfiler.collectGarbage")
                            return {
                                "heap": cdp.send("Runtime.getHeapUsage"),
                                "dom": cdp.send("Memory.getDOMCounters"),
                            }

                        if args.lifecycle:
                            page.evaluate(
                                'async ([backend, cycles]) => window.packBenchmark.run("lifecycle", [backend, cycles])',
                                [params[0], 10],
                            )
                        before = memory() if args.lifecycle else None
                        result = page.evaluate(
                            "async ([method, params]) => window.packBenchmark.run(method, params)",
                            [workload, params],
                        )
                        if args.lifecycle:
                            result["memoryBefore"] = before
                            result["memoryAfter"] = memory()
                            result["secondBatch"] = page.evaluate(
                                "async ([method, params]) => window.packBenchmark.run(method, params)",
                                [workload, params],
                            )
                            result["memoryAfterSecondBatch"] = memory()
                            if cdp:
                                cdp.detach()
                        if errors:
                            raise RuntimeError(str(errors))
                        row = {
                            "trial": trial + 1,
                            "workload": workload,
                            "parameters": params,
                            **result,
                        }
                        report["results"].append(row)
                        print(json.dumps(row), flush=True)
                    except Exception as exc:
                        raise RuntimeError(f"{workload} {params}: {errors}") from exc
                    finally:
                        page.close()
            browser.close()
        report["complete"] = True
    finally:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main()
