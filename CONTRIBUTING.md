# Contributing to PackAnimator

PackAnimator is an open-source, framework-independent JavaScript library for gesture-driven material interaction, procedural sound and physics-based animation. Our purpose is to make interactive digital materials accessible, extensible and adaptable across applications and platforms.

## Our contribution philosophy

**The merit of a contribution matters more than the identity or reputation of its contributor.**

Everyone is welcome to contribute. No formal qualifications, professional affiliation, prior project involvement or personal disclosure are required. We welcome code, documentation, tests, accessibility improvements, translations, bug reports, research and constructive criticism. Contributions are reviewed on their demonstrated value, correctness and alignment with the project, without favoritism or discrimination. We aim to make participation approachable for newcomers and experienced developers alike.

## Protecting the project and the public

Contributions must not knowingly introduce or materially enable avoidable harm through the project's functionality, distribution or maintenance. In particular, we do not accept malicious code, backdoors, covert tracking, unauthorized data collection, deliberately deceptive behavior, discriminatory functionality, sabotage or concealed vulnerabilities. Security research and demonstrations intended to diagnose or prevent harm are welcome when responsibly scoped and disclosed.

Reviewers assess foreseeable risks, not speculative guilt by association. Legitimate general-purpose functionality is not rejected merely because someone might misuse it. These are standards for accepting changes into the official repository, not additional restrictions on rights granted by the MIT License.

## Engineering principles

- Favor composable, independently reusable modules and clear public interfaces.
- Preserve framework independence and zero runtime dependencies in the core. Propose optional adapters separately when external dependencies offer substantial value.
- Prefer native browser APIs, maintainability and simplicity over unnecessary abstraction or duplication.
- Preserve accessibility, keyboard and touch support, reduced-motion behavior and explicit audio opt-in where relevant.
- Keep animation and presentation independent of application-specific decisions and data ownership.
- Protect backwards compatibility where reasonable; explain breaking changes, document migration paths and update TypeScript declarations as needed.
- Avoid regressions, unnecessary resource usage and hidden maintenance burdens. Clean up event listeners, timers, animation requests and audio resources.
- Document new public behavior and provide proportionate tests. State which platforms and browsers were actually tested.

## Coding conventions

Use modern ECMAScript and ES modules. Follow the established conventions of nearby code until automated formatting is introduced. The proposed uniform style is two-space indentation, single quotes where practical, semicolons, descriptive camelCase identifiers, PascalCase classes and kebab-case filenames. Prefer `const`, using `let` when reassignment is needed. Avoid implicit globals and unexplained constants. Comments should explain intent, assumptions and non-obvious algorithms rather than merely restating code.

Repository-wide ESLint, Prettier and EditorConfig configurations are included. The initial formatting baseline remains pending; do not mass-format code in unrelated changes. Do not mix unrelated formatting changes with behavioral changes. Generated distributions should be rebuilt from source rather than edited manually. Formatting tools are development tools, not runtime dependencies.

## Submitting a contribution

1. Fork the repository and create a focused branch. For major architectural changes, open an issue or discussion first where practical; minor fixes need no prior approval.
2. Make the change and add or update relevant tests and documentation. Explain the problem, approach, limitations and compatibility implications.
3. Run the relevant existing checks. The development workflow uses `npm run build`, `node --test tests/*.test.js`, and `npm test` for the combined suite (with the documented Python/Playwright prerequisites). If you cannot run a check, say so; maintainers can help.
4. Open a pull request. Respond constructively to feedback. Small, useful contributions are just as welcome as major features.

## Licensing and provenance

PackAnimator is distributed under the MIT License. By intentionally submitting a contribution for inclusion, you agree to license it under the MIT License and confirm that you have the necessary rights to do so. Contributors retain any copyright they own in their contributions. Preserve applicable third-party copyright and license notices; do not submit material whose licensing is incompatible with the project. Disclose relevant third-party sources or AI assistance when needed to evaluate provenance, correctness or licensing. No copyright assignment, separate contributor license agreement, or mandatory public real-name disclosure is required by this policy.

## Review and stewardship

Maintainers evaluate contributions for correctness, security, public benefit and foreseeable risk, maintainability, interoperability, accessibility, performance, documentation, testing and alignment with project objectives. The same criteria apply to everyone, including maintainers. Technical criticism is welcome; harassment, exclusion, personal attacks and obstruction are not.

A proposal may be accepted, revised, deferred or declined for documented project reasons. Where practical, reviewers explain their decisions and offer actionable suggestions. Contributors can request reconsideration with new evidence or a revised proposal. A contribution's acceptance does not confer special authority over others. Maintainers retain responsibility for release integrity and may revert changes that cause regressions or unacceptable risks.

The [Code of Conduct](CODE_OF_CONDUCT.md) governs participation in project spaces. Conduct moderation addresses behavior and safety, separately from technical review; it is not a judgment of the intrinsic merit of a patch.

Thank you for helping PackAnimator become a stronger, more open and more adaptable project.
