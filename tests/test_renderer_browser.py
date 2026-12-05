import os
import shutil
import unittest

from playwright.sync_api import sync_playwright

import test_browser


class RendererBrowserTests(unittest.TestCase):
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
            if engine == "chromium"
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

    def test_custom_renderer_lifecycle(self):
        result = self.page.evaluate(test_browser.browser_script("renderer-lifecycle"))
        for key in ("injected", "independent", "revealed", "hidden", "reset", "intact"):
            self.assertTrue(result[key], key)
        calls = result["calls"]
        self.assertEqual(calls[0], "configure")
        self.assertIn("render:0", calls)
        self.assertIn("render:1", calls)
        self.assertIn("particles:0", calls)
        self.assertLess(calls.index("opening"), calls.index("visible:false"))
        self.assertEqual(calls.count("destroy"), 1)
        self.assertEqual(calls[-1], "destroy")

    def test_wireframe_reference_renderer(self):
        result = self.page.evaluate(
            test_browser.browser_script("wireframe-renderer"),
            {
                "bundle": (test_browser.ROOT / "dist/packanimator.browser.js").read_text(),
                "reference": (test_browser.ROOT / "demo/wireframe-renderer.js").read_text(),
            },
        )
        self.assertEqual(
            result,
            {
                "intact": 2,
                "partial": 3,
                "edgeCount": 1,
                "revealed": True,
                "reset": 2,
                "cleaned": True,
            },
        )
