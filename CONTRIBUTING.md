# Contributing to Tiny Dept.

You can [fork Tiny Dept.](https://github.com/obaid/tinydept/fork), try a change and share it. You keep your rights to your work. Contributions are offered under the same [Community License](LICENSE) as the project. Keep the license and applicable notices with copies you share.

A reproducible bug report, a confusing setup step or a test for a missed case makes a useful first contribution. If the problem could expose someone's data or let someone act without permission, use [private security reporting](SECURITY.md).

[Search existing issues](https://github.com/obaid/tinydept/issues) or [open a GitHub issue](https://github.com/obaid/tinydept/issues/new/choose) for a bug, suggestion or documentation change. [What to include](https://tinydept.dev/docs/feedback).

## Reproduce a problem

Start with a small, disposable repository. The [practice run](docs/quickstart.md) gives you one file to check and two decisions to make. In an issue, include the following.

- The launcher version from `npx tinydept --version` and the running version from the sidebar. They can differ.
- Your OS, Node.js version, local or Docker execution, and which CLI you used.
- What you did, what you expected, what happened and the first relevant error. For a documentation problem, include a link to the section.

Replace private names, prompts, host paths, tokens and URLs with invented examples. Never attach a project database, raw run logs, account profiles or a real customer's files.

## Run the source checkout

Use macOS or Linux with Node.js 24, npm, Git, Bash and tar. Fork the repository, substitute your GitHub username below and create a topic branch.

```sh
git clone https://github.com/YOUR-USERNAME/tinydept.git
cd tinydept
git switch -c docs/first-run
npm ci
npm run build
npm test
```

For a dashboard with live UI edits, use a separate standalone data directory and an unused port. Open the address printed in the terminal. Press Ctrl+C to stop.

```sh
FOUNDRY_HOME="$(mktemp -d)" PORT=4183 npm run dev
```

To test project setup, build again after changes. From the source checkout, point the local launcher at a disposable Git repository, such as the one from [Create a practice repository](docs/quickstart.md#create-a-practice-repository). Stop any dashboard already running for that project first. Otherwise the launcher will reopen it.

```sh
launcher="$PWD/bin/tinydept.js"
cd /path/to/practice-repository
node "$launcher" --no-open
```

Check the dashboard version and folder. The `npx` command in the user guide normally fetches the published release. Manually creating a run can use your real coding subscription. The automated checks below use test CLIs.

## Choose checks for your change

Run commands from the Tiny Dept. checkout. Review unfamiliar code, package scripts and tutorial examples before running them. Use an isolated environment without personal credentials for untrusted changes.

| Change | Check |
| --- | --- |
| Any change | `npm run build` then `npm test` |
| Guide, links or setup | `npx playwright install chromium` once, then `npm run test:docs` |
| Dashboard or workflows | `npm run test:browser` including the guide and practice run |
| Connected services | `npm run test:integrations` with local test providers |
| Docker, recovery or previews | Follow the [operator test instructions](docs/reference/README.md#verification) |

The [CI workflow](https://github.com/obaid/tinydept/blob/main/.github/workflows/checks.yml) lists Linux dependencies. Live provider tests consume subscription usage and are optional. You do not need an npm publishing account.

## Edit the guide

The dashboard reads chapters from `docs/*.md` at build time. Give each chapter a single top-level heading, use second-level headings for sections, and register new chapters in `src/guideContent.js`. Link to another guide page with a relative filename such as `shipping.md`. For section links, use a short heading that works in both GitHub and the dashboard.

`npm run test:docs` checks internal destinations and code examples, opens every chapter at two widths, and exercises the practice run. The tutorial test runs shell blocks from `docs/quickstart.md` in a temporary project. Keep the commands safe for a reader to copy. Check external links separately. The [operator reference](docs/reference/README.md) is for deployment and administration.

## Submit a pull request

Push your branch to your fork, then [open a pull request](https://github.com/obaid/tinydept/compare) against `obaid/tinydept` on `main`. Start with what changed for the person using Tiny Dept. Link the issue if there is one.

Keep the change focused. Include a regression test for a bug and update the relevant guide when a user-facing step changes. Mention how to reproduce the result, which checks you ran and any checks you skipped. For interface changes, include redacted evidence at desktop and mobile widths.

Inspect `git diff --cached` before committing. Leave credentials, local factory data, screenshots of private projects, package archives and generated builds out of the PR. Version bumps and release tags belong to the [release process](https://github.com/obaid/tinydept/blob/main/RELEASING.md).
