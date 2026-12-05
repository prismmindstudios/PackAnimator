# Release gate — 0.1.0-alpha.1

This archive is a candidate, not a public release. Do not remove `private: true` until publication has been approved.

## Prepared

- MIT LICENSE and governance documents, with copyright notice for Sherif Ramadan.
- ESM package entries, declaration subpaths, browser bundle and npm allowlist.
- Local documentation hub, all offline demos, release and architecture notes.
- SSR-safe root and explicit/automatic browser registration choices.
- CI matrix for Chromium, Firefox, WebKit; code quality workflow with read-only default permissions.
- Issue and PR templates, code-quality configuration and new package tests.

## Pending before public launch

- Confirm npm name availability and repository/branding ownership; configure the canonical repository and issue URLs.
- Install development tooling, review transitive dependencies, generate and commit package-lock.json; run lint and dedicated formatting pass, rebuild, rerun tests, then enforce format check and use npm ci in CI.
- Run Firefox and WebKit matrix, verify real Safari/iOS and Chromebook devices, and validate conventional HTTP hosting and framework integration.
- Owner confirms code and artwork provenance and rights; complete security, accessibility and public API review.
- Configure GitHub private vulnerability reporting, a private community conduct reporting path, protected main branch and required CI checks. Review GitHub Actions pinning and release permissions.
- Verify tarball content and local installation, then sign off on version and documentation. Remove private flag only when authorized to publish; use an alpha npm dist-tag (e.g. npm publish --tag alpha) rather than latest. Establish npm account security and release workflow before actual upload.

No publication, remote repository changes, security contact configuration or CI execution has been performed on the user's behalf.
