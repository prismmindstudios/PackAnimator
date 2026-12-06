"""Execute actual bundled React/Vue consumers in Chromium (opt-in network gate)."""

import os
import shutil
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


def main():
    bundle = Path(sys.argv[1]).resolve()
    executable = os.environ.get("CHROMIUM_PATH") or shutil.which("chromium")
    options = {"executable_path": executable, "args": ["--no-sandbox"]} if executable else {}
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, **options)
        try:
            page = browser.new_page(reduced_motion="reduce")
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on(
                "console",
                lambda message: errors.append(message.text) if message.type == "error" else None,
            )
            page.set_content('<main><div id="react"></div><div id="vue"></div></main>')
            page.add_script_tag(path=bundle)
            result = page.evaluate("() => window.runFrameworkChecks()")
            assert result["passed"], result
            assert not errors, errors
            print(f"Real browser consumers passed: React {result['react']}, Vue {result['vue']}")
        finally:
            browser.close()


if __name__ == "__main__":
    main()
