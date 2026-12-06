import base64
import os
import re
import shutil
import unittest

from playwright.sync_api import sync_playwright

import test_browser


class CanvasBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        engine = os.environ.get("PACK_BROWSER", "chromium")
        executable = (
            os.environ.get("CHROMIUM_PATH")
            or shutil.which("chromium")
            or shutil.which("chromium-browser")
        )
        options = (
            {"executable_path": executable, "args": ["--no-sandbox"]}
            if engine == "chromium" and executable
            else {}
        )
        cls.browser = getattr(cls.playwright, engine).launch(headless=True, **options)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.page = self.browser.new_page(
            reduced_motion="reduce", viewport={"width": 1200, "height": 900}
        )
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(5000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        root = test_browser.ROOT
        html = (root / "demo/canvas-lab.html").read_text()
        self.page.set_content(re.sub(r"<script\b[^>]*>\s*</script>", "", html))
        artwork = base64.b64encode((root / "assets/atlas-wrapper.svg").read_bytes()).decode()
        config = {
            "theme": {"wrapperImage": f"data:image/svg+xml;base64,{artwork}"},
            "effects": {"sound": False},
        }
        self.page.evaluate(
            test_browser.browser_script("load-canvas-lab"),
            {
                "bundle": (root / "dist/packanimator.browser.js").read_text(),
                "canvas": (root / "src/canvas-renderer.js").read_text(),
                "adapters": (root / "src/adapters.js").read_text(),
                "config": config,
                "lab": (root / "demo/canvas-lab.js").read_text(),
            },
        )
        self.page.wait_for_function("animator.renderer.image.complete")
        self.page.locator("#canvas rip-pack [data-part=stage]").scroll_into_view_if_needed()

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def swipe(self, points):
        screen = self.page.evaluate(test_browser.browser_script("freeform-points"), points)
        self.page.mouse.move(*screen[0])
        self.page.mouse.down()
        for point in screen[1:]:
            self.page.mouse.move(*point, steps=12)
        self.page.mouse.up()

    def state(self):
        return self.page.evaluate(test_browser.browser_script("canvas-state"))

    def test_actual_canvas_pixels_and_reset(self):
        initial = self.state()
        self.assertEqual(initial["backend"], "canvas")
        self.assertEqual(initial["opaque"], 255)
        self.assertEqual(initial["outside"], 0)
        self.swipe([[150, 205], [220, 205]])
        partial = self.state()
        self.assertEqual(partial["state"], "partial")
        self.assertGreater(partial["cuts"], 0)
        self.assertLess(partial["cut"], 32)
        self.assertEqual(partial["opaque"], 255)
        self.page.locator("#reset").click()
        self.assertEqual(self.state()["cut"], 255)
        self.assertEqual(self.state()["cuts"], 0)

    def test_outside_in_reveal_and_independent_svg(self):
        self.swipe([[40, 205], [340, 205]])
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(self.state()["progress"], 1)
        self.assertEqual(
            self.page.evaluate('document.querySelector("#svg rip-pack").state'), "sealed"
        )
        self.assertEqual(self.state()["pending"], 0)

    def test_mode_fallback_and_canvas_remount(self):
        self.page.select_option("#mode", "seam")
        self.assertIn("svg", self.page.locator("#backend").text_content())
        self.assertEqual(self.page.locator("#canvas [data-canvas-surface]").count(), 0)
        self.page.select_option("#mode", "profile")
        self.assertIn("svg", self.page.locator("#backend").text_content())
        self.page.select_option("#mode", "freeform")
        self.assertIn("canvas", self.page.locator("#backend").text_content())
        self.assertEqual(self.page.locator("#canvas [data-canvas-surface]").count(), 1)

    def test_normal_motion_reveal_and_cancel(self):
        self.page.emulate_media(reduced_motion="no-preference")
        self.swipe([[40, 205], [340, 205]])
        self.page.wait_for_function("animator.renderer.phase > 0")
        self.page.evaluate("animator.reset()")
        self.assertEqual(self.state()["state"], "sealed")
        self.assertEqual(self.state()["pending"], 0)
        self.assertEqual(self.state()["cut"], 255)

    def test_mount_adapter_lifecycle(self):
        result = self.page.evaluate(test_browser.browser_script("adapter-lifecycle"))
        self.assertEqual(
            result, {"same": True, "updated": True, "events": 1, "removed": True, "destroyed": True}
        )


if __name__ == "__main__":
    unittest.main()
