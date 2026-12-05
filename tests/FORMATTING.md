# Test source readability

Tests are maintained source code, not generated artifacts. Use one statement per
line, descriptive test and fixture names, and clear setup/action/assertion groups.
Keep short Playwright expressions inline; put multi-statement or complex browser
callbacks in `tests/browser_scripts/` as ordinary JavaScript function expressions.
The Python `browser_script(name)` helper loads those callbacks by name. Use an
optional single-line `/* global ... */` comment for any application globals needed
by ESLint. Do not add top-level module imports or exports to these expressions.

## Local setup

From the repository root, install the locked JavaScript development dependencies
and the pinned Python formatter into the same virtual environment used for tests:

```sh
npm ci
source .venv/bin/activate
python -m pip install -r tests/requirements-format.txt
```

If a virtual environment does not exist, create one with `python3 -m venv .venv`.
Install Playwright separately using `python -m pip install -r tests/requirements.txt`
when running browser tests for the first time.

## Format and verify

```sh
npm run format
bash scripts/format-tests.sh --write
npm run build
npm run format:check
npm run lint
npm run check:types
npm run test:unit
bash scripts/format-tests.sh --check
```

Prettier covers JavaScript and TypeScript tests recursively (including the browser
fixtures); Black covers Python tests. Both are development-only tools. The
separate **Test source formatting** workflow checks the formatting on pushes and
pull requests without rewriting tracked files. Add this check to your required
branch checks if you use branch protection. Generated bundles and standalone
HTML are still rebuilt, not hand-formatted.

Optional npm aliases can be added with these commands (no new npm dependencies):

```sh
npm pkg set 'scripts.format:tests=bash scripts/format-tests.sh --write' \
  'scripts.format:tests:check=bash scripts/format-tests.sh --check'
```

Then run `npm run format:tests` and `npm run format:tests:check`.
