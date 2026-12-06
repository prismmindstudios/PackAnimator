import json
import os
import shutil
import unittest

from playwright.sync_api import sync_playwright

import test_browser


class StudioBrowserTests(unittest.TestCase):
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
            reduced_motion="reduce", viewport={"width": 1366, "height": 900}
        )
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(5000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.set_content((test_browser.ROOT / "studio.html").read_text())
        self.page.wait_for_function(
            'document.querySelector("#studio-status").textContent === "Studio ready."'
        )

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def config(self):
        return json.loads(self.page.locator("#config-json").input_value())

    def apply_json(self, config):
        self.page.locator("#config-json").fill(json.dumps(config))
        self.page.locator("#import-json").click()

    def test_offline_artwork_and_outside_in_gesture(self):
        self.assertTrue(self.config()["theme"]["wrapperImage"].startswith("data:image/svg+xml;"))
        self.page.locator("#packs rip-pack [data-part=stage]").scroll_into_view_if_needed()
        points = self.page.evaluate(
            test_browser.browser_script("studio-points"), [[40, 200], [340, 200]]
        )
        self.page.mouse.move(*points[0])
        self.page.mouse.down()
        self.page.mouse.move(*points[1], steps=20)
        self.page.mouse.up()
        self.page.wait_for_function(
            'document.querySelector("#pack-state").textContent === "revealed"'
        )
        self.assertEqual(self.page.locator("#pack-progress").text_content(), "100%")
        self.page.locator("#reset-preview").click()
        self.assertEqual(self.page.locator("#pack-state").text_content(), "sealed")

    def test_material_controls_update_preview_and_export(self):
        self.page.get_by_label("Preset", exact=True).select_option("paper")
        self.assertEqual(self.config()["material"]["reflectivity"], 0.12)
        self.assertEqual(
            self.page.evaluate('document.querySelector("rip-pack").animator.material.preset'),
            "paper",
        )
        self.page.get_by_text("Finish", exact=True).click()
        self.page.locator("#advanced-finish").uncheck()
        self.assertFalse(self.config()["material"]["appearance"])
        self.assertIn('"appearance": false', self.page.locator("#integration-code").input_value())

    def test_import_is_transactional_and_rejects_invalid_config(self):
        self.apply_json({"tearMode": "seam", "cards": [{"id": "test", "name": "Test"}]})
        self.assertEqual(self.config()["tearMode"], "seam")
        self.assertEqual(
            self.page.evaluate('document.querySelector("rip-pack").animator.cards[0].name'), "Test"
        )
        self.apply_json({"tearSegments": 0})
        self.assertIn("tearSegments", self.page.locator("#studio-status").text_content())
        self.assertEqual(
            self.page.evaluate('document.querySelector("rip-pack").config.tearMode'), "seam"
        )
        self.page.locator("#export-json").click()
        self.assertEqual(self.config()["cards"][0]["id"], "test")

    def test_independent_instances_and_remount_cleanup(self):
        self.page.evaluate(
            'window.previousStudioController = document.querySelector("rip-pack").animator'
        )
        self.page.locator("#instances").select_option("2")
        self.assertEqual(self.page.locator("#packs rip-pack").count(), 2)
        self.assertEqual(self.page.evaluate("previousStudioController.state"), "destroyed")
        self.page.locator("#packs rip-pack").first.locator("[data-part=open]").click()
        self.page.wait_for_function(
            'document.querySelector("#packs rip-pack").state === "revealed"'
        )
        self.assertEqual(
            self.page.evaluate('document.querySelectorAll("#packs rip-pack")[1].state'), "sealed"
        )
        self.page.locator("#reset-preview").click()
        self.assertEqual(self.page.locator("#pack-state").text_content(), "sealed")

    def test_cards_add_reorder_and_remove(self):
        self.page.get_by_text("Collectible cards", exact=True).click()
        initial = self.config()["cards"]
        self.page.locator("#add-card").click()
        self.assertEqual(len(self.config()["cards"]), len(initial) + 1)
        self.page.get_by_role("button", name="Move up", exact=True).last.click()
        self.assertEqual(self.config()["cards"][-2]["id"], "CARD-1")
        self.page.get_by_role("button", name="Remove", exact=True).nth(len(initial) - 1).click()
        self.assertEqual(self.config()["cards"], initial)

    def test_diagnostics_and_independent_timeline(self):
        self.page.locator("#monitor").check()
        self.page.wait_for_function('document.querySelector("#fps").textContent !== "—"')
        self.page.locator("#monitor").uncheck()
        self.page.locator("#clear-metrics").click()
        self.assertEqual(self.page.locator("#fps").text_content(), "—")
        self.page.locator("#timeline-play").click()
        self.page.wait_for_function(
            'document.querySelector("#timeline-state").textContent === "completed"'
        )
        self.assertEqual(self.page.locator("#pack-state").text_content(), "sealed")
        self.assertIn("timeline.add", self.page.locator("#timeline-code").input_value())

    def test_local_artwork_and_json_file_import(self):
        self.page.locator("#import-file").set_input_files(
            {
                "name": "config.json",
                "mimeType": "application/json",
                "buffer": b'{"tearMode":"profile"}',
            }
        )
        self.page.wait_for_function(
            'document.querySelector("#studio-status").textContent === "Configuration imported."'
        )
        self.assertEqual(self.config()["tearMode"], "profile")
        self.page.get_by_text("Artwork", exact=True).click()
        # A tiny valid PNG, embedded in the exported configuration.
        import base64

        png = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2QAAAAASUVORK5CYII="
        )
        self.page.get_by_label("Choose a local image", exact=True).first.set_input_files(
            {"name": "wrapper.png", "mimeType": "image/png", "buffer": png}
        )
        self.page.wait_for_function(
            'document.querySelector("rip-pack").config.theme.wrapperImage.startsWith("data:image/png;")'
        )
        self.assertTrue(self.config()["theme"]["wrapperImage"].startswith("data:image/png;"))
        with self.page.expect_download() as download:
            self.page.locator("#download-json").click()
        self.assertEqual(download.value.suggested_filename, "packanimator-config.json")

    def test_narrow_layout_has_no_horizontal_page_overflow(self):
        self.page.set_viewport_size({"width": 375, "height": 812})
        self.assertTrue(self.page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertTrue(self.page.locator("#packs rip-pack").is_visible())


if __name__ == "__main__":
    unittest.main()
