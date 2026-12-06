# PackAnimator Studio — alpha.5

Run `npm run build`, then open `studio.html` directly or from the documentation homepage. The built Studio is a single HTML file with embedded library, controls and fictional example artwork. The modular source under `demo/` is for development; the generated root Studio is the supported entry point.

## Workflow

- Start with the default full-surface foil interaction. Choose a tearing mode, material preset, resistance and mesh resolution. In freeform mode the existing 5% detached-area opening rule and mesh cap still apply; the seam threshold and reverse-seam option are disabled in the UI.
- Set finish parameters, audio volume/filters, wrapper glow, debris, revealed-card hover, tilt and shine. Advanced cut appearance applies to the freeform SVG renderer. The preset selector restores material-specific mechanical, acoustic and optical defaults.
- Customize colors, dimensions, wrapper and card-back artwork. Add, remove and reorder up to 20 fictional cards; IDs must be unique. Paste image URLs or select local PNG, JPEG, GIF or WebP files (2 MiB per file). Local files are read in the browser, embedded as data URLs, and not uploaded. Remote image URLs are fetched by the browser, and relative image URLs depend on the deployment location.
- Each committed setting change remounts and resets the previews. One, two or four independent components can be tested. Use the explicit reset and open controls, or natural pointer gestures. Enable sound before a trusted user gesture. Use the pack's own sound toggle for a temporary audition; change the Studio Sound control to export the setting.
- Enable frame monitoring when needed. The measurements describe browser animation callback intervals, not GPU/compositor performance. Hidden tabs suspend monitoring. Diagnostics are cleared when previews are rebuilt.
- The Timeline experiment uses the independent `Timeline` class and exports a separate snippet. Its delay, duration and easing do not alter the built-in pack reveal sequence.

## Exchange

JSON contains a serializable, allowlisted subset of `PackOptions`, not a Studio project file containing arbitrary JavaScript. Import from pasted JSON or a local JSON file validates before replacing configuration. Unsupported fields (including renderer factories, custom callbacks and unexposed effect options) are rejected; omitted supported fields use defaults. JSON downloads and integration code reflect the current applied settings, not unapplied edits in the JSON textarea. Embedded artwork can make exports large. Imports are limited to 64 MiB of JSON text (character count approximation).

Integration code assumes an existing `<rip-pack>` element and a bundler or import map that resolves `packanimator/browser`. For a local HTTP deployment use the existing `dist/packanimator.browser.js` entry instead. Do not load both entries on the same page. No configuration is stored on a server or in browser storage.

## Boundaries

Studio does not introduce runtime dependencies, change the core interaction engine, expose custom renderer source editing, or change the fixed pack reveal timeline. Specialist labs remain available for detailed experiments. Built-in artwork and local images work offline; external images require network access. Use the root generated page, not the `demo/studio.html` template, for offline use.
