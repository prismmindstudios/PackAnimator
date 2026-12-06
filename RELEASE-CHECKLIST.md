# Release gates — 0.1.0-beta.2

The alpha feature set is frozen. This is a beta development milestone, not npm publication. Keep `private: true` until the maintainer explicitly approves publication.

## Established baseline

- MIT licensing and governance, canonical GitHub repository, ESM exports and TypeScript declarations.
- SVG default renderer, optional Canvas full-surface renderer, native component, optional React/Vue factories, Studio and specialist labs.
- Alpha.6 cross-browser, formatting and quality CI passed at the released baseline.

## Required beta.1 checks

- [ ] Verify the feature branch against the alpha.6 tag and confirm no unintended API changes.
- [ ] Run `npm ci`, formatting, lint, type checks, build and all three browser suites.
- [ ] Run `npm run test:package` after building to check the installed tarball, its exports and consumer types.
- [ ] Pass both Framework interoperability CI jobs (real React 18/19, Vue 3, server rendering and Chromium lifecycle checks). These tests install exact direct dependency versions into a disposable consumer; transitive resolutions are not yet locked.
- [ ] Check the keyboard opening/reset path, outside-in touch gestures, heading changes during partial tearing and renderer cleanup on a physical Chromebook; test real Safari/iOS separately.
- [ ] Compare SVG/Canvas responsiveness and memory under repeat reveals and multiple instances. Record measured results rather than assuming one backend is faster.

## Before the first public npm release

- [ ] Confirm registry name availability, account ownership, 2FA and trusted publishing permissions. Do not publish under `latest` during beta.
- [ ] Review dependencies, action pinning, security contacts, private vulnerability reporting and branch protection. Add the new CI gate to required checks.
- [ ] Complete accessibility review with keyboard, reduced motion, contrast and screen-reader checks; document known limitations.
- [ ] Complete code and artwork provenance review, API stability sign-off, browser compatibility matrix and final tarball review.
- [ ] Approve the release candidate and public publication separately. Remove `private: true` only when authorized.

A checked box must reflect actual verification; the existence of a test or workflow does not mean it has passed.

## Beta.2 benchmark and audit milestones

- [ ] Run the benchmark smoke workflow (including real GSAP, Anime.js and Motion). Verify all transform endpoints and SVG/Canvas cleanup checks.
- [ ] Run and retain full repeated benchmark JSON on the maintainer's Chromebook. Measure baseline and candidate under the same device, settings and browser. Review p95 cut update cost and callback cadence; see [BENCHMARKS.md](BENCHMARKS.md).
- [ ] Implement and run the six direct pack-opening comparisons identified in BENCHMARKS.md, or explicitly document/approve non-equivalent or unavailable cases. Keep subsystem comparisons separate; no unsupported claim of overall speed.
- [ ] Run `npm run benchmark -- --lifecycle --output /tmp/pack-lifecycle.json` and inspect heap snapshots, detached-node counts and memory after repeated mount/reveal/reset/unmount cycles. Distinguish JS heap from renderer/GPU allocation.
- [ ] Pass new keyboard/card selection, accessible control, progress, and literal-text security regressions. Manually verify keyboard traversal, focus restoration, zoom, contrast, actual screen-reader output and physical touch devices. These checks are not a WCAG certification.
- [ ] Run `npm audit --omit=dev` and `npm audit --audit-level=high`, review the dev dependency advisories, exact action versions and release provenance. Document and resolve applicable findings. A zero-dependency runtime does not establish absence of security defects.
- [ ] Review third-party image URLs and Content Security Policy for host applications. Studio validates JSON and image schemes, but direct application configuration and custom renderers are trusted developer inputs. No arbitrary code execution from imported JSON is supported.
- [ ] Re-run installed-package and React/Vue integration gates, all three browsers, formatting and lint. Keep `private: true` and no public publishing until explicit authorization.
