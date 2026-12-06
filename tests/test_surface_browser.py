import os
import shutil
import unittest

from playwright.sync_api import sync_playwright

import test_browser


class SurfaceBrowserTests(unittest.TestCase):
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
        self.enable_surface()

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def enable_surface(self, options=None):
        self.page.evaluate(test_browser.browser_script("enable-surface"), options or {})
        self.page.locator("#first [data-part=stage]").scroll_into_view_if_needed()

    def swipe(self, points):
        screen = self.page.evaluate(test_browser.browser_script("freeform-points"), points)
        self.page.mouse.move(*screen[0])
        self.page.mouse.down()
        for point in screen[1:]:
            self.page.mouse.move(*point, steps=12)
        self.page.mouse.up()

    def state(self):
        return self.page.evaluate(test_browser.browser_script("surface-state"))

    def test_vertical_split_opens_and_reset_restores_surface(self):
        self.swipe([[190, 61], [190, 349]])
        self.page.wait_for_function('animator.state === "revealed"')
        result = self.state()
        self.assertEqual(result["progress"], 1)
        self.assertEqual(result["regions"], 2)
        self.assertEqual(result["pieces"], 2)
        self.assertTrue(result["mask"])
        self.assertEqual(self.page.evaluate("document.querySelector('#second').state"), "sealed")
        self.page.evaluate("animator.reset()")
        result = self.state()
        self.assertEqual(result["state"], "sealed")
        self.assertEqual(result["edges"], 0)
        self.assertEqual(result["pieces"], 1)
        self.assertEqual(result["mask"], "")
        self.assertEqual(result["progress"], 0)

    def test_interior_cuts_at_top_and_bottom_persist_and_retrace_is_silent(self):
        self.swipe([[120, 90], [260, 90]])
        first = self.state()
        self.assertEqual(first["state"], "partial")
        self.assertGreater(first["edges"], 0)
        self.swipe([[260, 90], [120, 90]])
        self.assertEqual(self.state()["edges"], first["edges"])
        self.swipe([[120, 320], [260, 320]])
        result = self.state()
        self.assertEqual(result["regions"], 1)
        self.assertGreater(result["edges"], first["edges"])
        self.assertEqual(result["state"], "partial")
        self.assertTrue(result["mask"])
        self.assertLess(result["progress"], 1)

    def test_connecting_separate_vertical_cuts_reveals(self):
        self.swipe([[190, 61], [190, 160]])
        self.swipe([[190, 349], [190, 250]])
        self.assertEqual(self.state()["regions"], 1)
        self.assertEqual(self.state()["state"], "partial")
        self.swipe([[190, 160], [190, 250]])
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(self.state()["regions"], 2)

    def test_nonpersistent_cuts_clear_and_accessible_button_still_opens(self):
        self.enable_surface({"persistentTearing": False})
        self.swipe([[150, 80], [150, 140]])
        result = self.state()
        self.assertEqual(result["edges"], 0)
        self.assertEqual(result["state"], "sealed")
        self.page.locator("#first [data-part=open]").click()
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(self.state()["progress"], 1)
        self.assertEqual(self.state()["pieces"], 1)

    def test_normal_motion_animates_disconnected_pieces_and_cleans_up(self):
        self.enable_surface({"reducedMotion": False})
        self.swipe([[190, 61], [190, 349]])
        self.page.wait_for_function('animator.state === "revealed"')
        result = self.state()
        self.assertEqual(result["pieces"], 2)
        self.assertEqual(result["animations"], 2)
        self.page.evaluate("animator.reset()")
        self.assertEqual(self.state()["animations"], 0)
        self.assertEqual(self.state()["pieces"], 1)
        self.assertEqual(self.page.evaluate("animator.particles.length"), 0)

    def test_documentation_link_targets_lab_and_wireframe_uses_surface(self):
        root = test_browser.ROOT
        self.page.set_content((root / "index.html").read_text())
        link = self.page.get_by_role("link", name="Try freeform tearing (HTTP)")
        self.assertEqual(link.get_attribute("href"), "demo/freeform-lab.html")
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
        self.page.locator("#wireframe [data-part=stage]").scroll_into_view_if_needed()
        self.assertTrue(self.state()["wireframe"])
        self.swipe([[190, 349], [190, 61]])
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(self.state()["pieces"], 2)
        self.assertEqual(self.page.evaluate('document.querySelector("#standard").state'), "sealed")

    def test_horizontal_swipes_can_start_outside_either_side(self):
        for points in ([[25, 205], [355, 205]], [[355, 205], [25, 205]]):
            with self.subTest(points=points):
                self.enable_surface()
                # One large pointer movement also checks fast swipes across the foil.
                start, end = self.page.evaluate(
                    test_browser.browser_script("freeform-points"), points
                )
                self.page.mouse.move(*start)
                self.page.mouse.down()
                self.page.mouse.move(*end)
                self.page.mouse.up()
                self.page.wait_for_function('animator.state === "revealed"')
                self.assertEqual(self.state()["regions"], 2)
                self.assertEqual(self.state()["progress"], 1)

    def test_vertical_swipe_can_start_above_wrapper(self):
        self.swipe([[190, 25], [190, 390]])
        self.page.wait_for_function('animator.state === "revealed"')
        self.assertEqual(self.state()["regions"], 2)

    def test_outside_only_gesture_leaves_material_untouched(self):
        self.page.evaluate(
            "() => { animator.tearAudio.update = () => { throw Error('Unexpected audio update'); }; }"
        )
        start, end = self.page.evaluate(
            test_browser.browser_script("freeform-points"), [[25, 100], [25, 310]]
        )
        self.page.mouse.move(*start)
        self.page.mouse.down()
        self.assertEqual(self.page.evaluate("animator.$('glow').getAttribute('opacity')"), "0")
        self.page.mouse.move(*end, steps=12)
        self.page.mouse.up()
        self.swipe([[45, 25], [335, 25]])
        result = self.state()
        self.assertEqual(result["state"], "sealed")
        self.assertEqual(result["edges"], 0)
        self.assertEqual(result["progress"], 0)
        self.assertEqual(result["regions"], 1)
        self.assertEqual(self.page.evaluate("animator.tearAudio.grains"), 0)
        self.assertEqual(self.page.evaluate("animator.$('glow').getAttribute('opacity')"), "0")

    def test_outside_in_partial_cut_and_reset(self):
        self.swipe([[25, 100], [155, 100]])
        result = self.state()
        self.assertEqual(result["state"], "partial")
        self.assertGreater(result["edges"], 0)
        self.assertLess(result["progress"], 1)
        self.assertEqual(
            self.page.evaluate(
                "Math.min(...animator.surface.snapshot().edges.flat().map(p => p[0]))"
            ),
            88,
        )
        self.page.evaluate("animator.reset()")
        self.assertEqual(self.state()["edges"], 0)
        self.assertEqual(self.state()["state"], "sealed")

    def test_full_surface_touch_swipe(self):
        self.touch_swipe([[190, 61], [190, 349]])

    def test_outside_in_horizontal_touch_swipe(self):
        self.touch_swipe([[25, 205], [355, 205]])

    def touch_swipe(self, points):
        if os.environ.get("PACK_BROWSER", "chromium") != "chromium":
            self.skipTest("CDP touch swipes are Chromium-specific")
        page = self.browser.new_page(
            viewport={"width": 390, "height": 750},
            has_touch=True,
            is_mobile=True,
            reduced_motion="reduce",
        )
        self.addCleanup(page.close)
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        page.set_content((test_browser.ROOT / "rip-atlas.html").read_text())
        page.wait_for_function('window.animator?.state === "sealed"')
        page.evaluate(test_browser.browser_script("enable-surface"), {})
        page.locator("#first [data-part=stage]").scroll_into_view_if_needed()
        coordinates = page.evaluate(test_browser.browser_script("freeform-points"), points)
        cdp = page.context.new_cdp_session(page)
        start, end = coordinates
        cdp.send(
            "Input.dispatchTouchEvent",
            {"type": "touchStart", "touchPoints": [{"x": start[0], "y": start[1]}]},
        )
        for i in range(1, 21):
            point = {
                "x": start[0] + (end[0] - start[0]) * i / 20,
                "y": start[1] + (end[1] - start[1]) * i / 20,
            }
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [point]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        page.wait_for_function('animator.state === "revealed"')
