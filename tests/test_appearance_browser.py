import os
import shutil
import unittest

from playwright.sync_api import sync_playwright

import test_browser


class AppearanceBrowserTests(unittest.TestCase):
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

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def enable(self, options=None):
        self.page.evaluate(test_browser.browser_script("enable-surface"), options or {})
        self.page.locator("#first [data-part=stage]").scroll_into_view_if_needed()

    def swipe(self, points):
        screen = self.page.evaluate(test_browser.browser_script("freeform-points"), points)
        self.page.mouse.move(*screen[0])
        self.page.mouse.down()
        for point in screen[1:]:
            self.page.mouse.move(*point, steps=12)
        self.page.mouse.up()

    def appearance(self):
        return self.page.evaluate(test_browser.browser_script("surface-appearance-state"))

    def test_crease_and_fold_paths_persist_and_reset(self):
        self.enable()
        initial = self.appearance()
        self.assertEqual(initial["fold"], "")
        self.assertGreater(initial["opacity"], 0)
        self.swipe([[25, 100], [155, 100], [180, 140]])
        cut = self.appearance()
        self.assertTrue(cut["fold"])
        self.assertTrue(cut["shadow"])
        self.assertTrue(cut["crease"])
        self.assertTrue(cut["mask"])
        self.assertNotEqual(initial["lighting"], cut["lighting"])
        self.assertEqual(self.page.evaluate("animator.state"), "partial")
        self.page.evaluate("animator.reset()")
        self.assertEqual(self.appearance(), initial)

    def test_classic_appearance_does_not_change_cut_geometry(self):
        self.enable()
        self.swipe([[25, 125], [150, 125]])
        advanced = self.page.evaluate("animator.surface.snapshot()")
        self.enable({"material": {"appearance": False}})
        self.swipe([[25, 125], [150, 125]])
        self.assertEqual(self.page.evaluate("animator.surface.snapshot()"), advanced)
        self.assertFalse(self.appearance()["advanced"])
        self.assertEqual(self.appearance()["opacity"], 0)
        self.assertEqual(self.appearance()["fold"], None)

    def test_matte_finish_and_independent_instance_cleanup(self):
        self.enable({"material": {"preset": "paper"}})
        self.assertEqual(self.appearance()["opacity"], 0)
        self.assertTrue(self.appearance()["advanced"])
        self.assertEqual(self.page.evaluate("document.querySelector('#second').state"), "sealed")
        self.page.evaluate("animator.destroy()")
        self.assertEqual(self.page.locator("#first [data-surface-layer]").count(), 0)
        self.assertEqual(self.page.locator("#first [data-surface-spectrum]").count(), 0)
        self.assertEqual(self.page.evaluate("document.querySelector('#second').state"), "sealed")

    def test_fragment_flex_respects_motion_preference(self):
        self.enable({"reducedMotion": False})
        self.swipe([[25, 205], [355, 205]])
        self.page.wait_for_function('animator.state === "revealed"')
        flex = self.page.evaluate(test_browser.browser_script("surface-flex-keyframes"))
        self.assertEqual(len(flex), 2)
        for result in flex:
            self.assertEqual(result["count"], 3)
            self.assertLess(result["determinant"], 1)
            self.assertGreater(result["determinant"], 0)
        self.page.evaluate("animator.reset()")
        self.assertEqual(self.page.evaluate("animator.renderer.surfaceLayer.animations.length"), 0)
        self.enable({"reducedMotion": True})
        self.swipe([[25, 205], [355, 205]])
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(self.page.evaluate("animator.renderer.surfaceLayer.animations.length"), 0)

    def test_lab_material_controls_and_wireframe_reference(self):
        root = test_browser.ROOT
        self.page.set_content((root / "demo/freeform-lab.html").read_text())
        self.page.evaluate(
            test_browser.browser_script("load-surface-lab"),
            {
                "bundle": (root / "dist/packanimator.browser.js").read_text(),
                "reference": (root / "demo/wireframe-renderer.js").read_text(),
                "config": (root / "demo/config.js").read_text(),
                "lab": (root / "demo/freeform-lab.js").read_text(),
            },
        )
        self.assertEqual(self.page.locator("#wireframe [data-surface-spectrum]").count(), 0)
        self.assertEqual(self.page.locator("#standard [data-surface-spectrum]").count(), 1)
        self.page.locator("#surface-material").select_option("paper")
        self.assertEqual(
            self.page.locator("#standard [data-surface-spectrum]").get_attribute("opacity"), "0"
        )
        self.page.locator("#surface-advanced").uncheck()
        self.assertEqual(self.page.locator("#standard [data-surface-spectrum]").count(), 0)
        self.assertTrue(self.page.locator("#surface-curl").is_disabled())
        self.page.locator("#surface-advanced").check()
        self.assertEqual(self.page.locator("#standard [data-surface-spectrum]").count(), 1)
        self.assertIn('"preset": "paper"', self.page.locator("#surface-config").text_content())
