import os
import shutil
import unittest

from playwright.sync_api import sync_playwright

import test_browser


class BetaBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        engine = os.environ.get("PACK_BROWSER", "chromium")
        executable = os.environ.get("CHROMIUM_PATH") or shutil.which("chromium")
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
        self.page.evaluate(test_browser.browser_script("enable-surface"), {})
        self.pack = self.page.locator("#first")
        self.pack.locator("[data-part=stage]").scroll_into_view_if_needed()

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def test_heading_change_preserves_partial_cut_and_controller(self):
        start, end = self.page.evaluate(
            test_browser.browser_script("freeform-points"), [[40, 205], [170, 205]]
        )
        self.page.mouse.move(*start)
        self.page.mouse.down()
        self.page.mouse.move(*end, steps=12)
        self.page.mouse.up()
        self.assertEqual(self.page.evaluate("animator.state"), "partial")
        snapshot = self.page.evaluate("animator.surface.snapshot()")
        self.pack.evaluate("pack => pack.setAttribute('heading', 'Renamed pack')")
        self.assertEqual(self.pack.locator("h1").inner_text(), "Renamed pack")
        self.assertTrue(self.pack.evaluate("pack => pack.animator === window.animator"))
        self.assertEqual(self.page.evaluate("animator.surface.snapshot()"), snapshot)
        self.pack.evaluate("pack => pack.removeAttribute('heading')")
        self.assertEqual(self.pack.locator("h1").inner_text(), "Collectible pack")
        self.assertEqual(self.page.evaluate("animator.surface.snapshot()"), snapshot)

    def test_keyboard_open_and_reset_with_reduced_motion(self):
        open_button = self.pack.get_by_role("button", name="Open without dragging")
        open_button.press("Enter")
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(self.page.evaluate("animator.progress"), 1)
        self.pack.get_by_role("button", name="Reset").press("Space")
        self.page.wait_for_function('animator.state === "sealed"')
        self.assertEqual(self.page.evaluate("animator.progress"), 0)
        self.assertEqual(
            self.pack.locator("[role=progressbar]").get_attribute("aria-valuenow"), "0"
        )


if __name__ == "__main__":
    unittest.main()
