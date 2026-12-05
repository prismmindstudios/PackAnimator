import os
import shutil
import unittest

from playwright.sync_api import sync_playwright

import test_browser


class FreeformBrowserTests(unittest.TestCase):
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
        self.page = self.browser.new_page(reduced_motion="reduce")
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(5000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.set_content((test_browser.ROOT / "rip-atlas.html").read_text())
        self.page.wait_for_function('window.animator?.state === "sealed"')
        self.page.evaluate(test_browser.browser_script("enable-freeform"))
        self.page.locator("#first [data-part=stage]").scroll_into_view_if_needed()

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def swipe(self, points):
        screen = self.page.evaluate(test_browser.browser_script("freeform-points"), points)
        self.page.mouse.move(*screen[0])
        self.page.mouse.down()
        for point in screen[1:]:
            self.page.mouse.move(*point, steps=12)
        self.page.mouse.up()

    def test_curved_tear_persistence_and_reset(self):
        self.swipe([[90, 160], [140, 215], [190, 180]])
        self.assertEqual(self.page.evaluate("animator.state"), "partial")
        progress = self.page.evaluate("animator.progress")
        self.assertGreater(progress, 0.4)
        self.assertLess(progress, 0.65)
        original = self.page.evaluate("animator.freeformPath")
        samples = [y for y in original if y is not None]
        self.assertGreater(max(samples) - min(samples), 25)
        self.swipe([[190, 180], [140, 215], [90, 160]])
        self.assertEqual(self.page.evaluate("animator.progress"), progress)
        self.assertEqual(self.page.evaluate("animator.freeformPath"), original)
        self.assertEqual(self.page.evaluate("document.querySelector('#second').state"), "sealed")
        self.page.evaluate("animator.reset()")
        self.assertEqual(self.page.evaluate("animator.progress"), 0)
        self.assertTrue(self.page.evaluate("animator.freeformPath.every(y => y === null)"))

    def test_reverse_freeform_reveals(self):
        self.swipe([[292, 190], [240, 250], [160, 160], [88, 220]])
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(self.page.evaluate("animator.progress"), 1)


if __name__ == "__main__":
    unittest.main()
