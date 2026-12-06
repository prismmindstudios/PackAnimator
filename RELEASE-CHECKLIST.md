# Release gates — 0.1.0-beta.1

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
