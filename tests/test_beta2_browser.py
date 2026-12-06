import os
import shutil
import unittest

from playwright.sync_api import sync_playwright

import test_browser


class Beta2BrowserTests(unittest.TestCase):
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
        self.pack = self.page.locator("#first")

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def test_accessible_names_progress_and_keyboard_card_selection(self):
        self.page.evaluate(
            test_browser.browser_script("enable-surface"),
            {
                "presentation": "grid",
                "cards": [
                    {"id": "a", "name": "First collectible"},
                    {"id": "b", "name": "Second collectible"},
                ],
            },
        )
        open_button = self.pack.get_by_role("button", name="Open without dragging")
        progress = self.pack.get_by_role("progressbar", name="Tear progress")
        self.assertEqual(progress.get_attribute("aria-valuenow"), "0")
        self.assertTrue(
            self.pack.get_by_role("checkbox", name="Enable reactive tear sound").is_visible()
        )
        open_button.focus()
        self.page.keyboard.press("Enter")
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(progress.get_attribute("aria-valuenow"), "100")
        first = self.pack.get_by_role("button", name="First collectible", exact=True)
        second = self.pack.get_by_role("button", name="Second collectible", exact=True)
        self.assertEqual(first.get_attribute("aria-pressed"), "true")
        second.focus()
        self.page.keyboard.press("Space")
        self.assertEqual(first.get_attribute("aria-pressed"), "false")
        self.assertEqual(second.get_attribute("aria-pressed"), "true")
        self.assertIn("Second collectible", self.pack.get_by_role("status").inner_text())
        for control in (first, second, self.pack.get_by_role("button", name="Reset")):
            bounds = control.bounding_box()
            self.assertGreaterEqual(bounds["width"], 24)
            self.assertGreaterEqual(bounds["height"], 24)

    def test_untrusted_text_is_rendered_literally(self):
        payload = '<img src="x" onerror="window.beta2Injected=true">'
        self.page.evaluate(
            test_browser.browser_script("enable-surface"),
            {"cards": [{"id": "test", "name": payload, "symbol": payload}]},
        )
        self.pack.evaluate("(pack, heading) => pack.setAttribute('heading', heading)", payload)
        self.assertEqual(self.pack.locator("h1").inner_text(), payload)
        self.pack.get_by_role("button", name="Open without dragging").press("Enter")
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(self.pack.locator("[data-part=card-name]").inner_text(), payload)
        self.assertEqual(self.pack.locator("img[onerror]").count(), 0)
        self.assertFalse(self.page.evaluate("Boolean(window.beta2Injected)"))


if __name__ == "__main__":
    unittest.main()
