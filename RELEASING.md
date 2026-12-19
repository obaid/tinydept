# Releasing Tiny Dept.

Version 0.3.0 ships as a [direct download](https://tinydept.dev/v0.3.0.tgz). Follow the [website release procedure](website/README.md) for that channel. Do not push an npm release tag for a direct-only release. The direct archive sets `tinydeptDirect` so that the server never checks for updates from the unclaimed package.

Before switching to the registry, verify ownership and first publication of `tinydept`, check the trusted publisher on all three packages against `obaid/tinydept`, `publish.yml` and the `npm` environment, and switch the CLI, docs and MCP examples together. Check the archives and their installed commands again.

A stable Git tag on a commit already in `main` releases three public npm packages (`tinydept`, `@obaidahmed/foundry` and `dev-factory`). Branch pushes and pull requests only run checks. Keep access to push version tags and edit workflows limited to release maintainers.

## Before opening the repository

- Confirm the project license with the owner. Check the license file, both package manifests, the lockfile and all three package archives. See [GitHub’s licensing guide](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository). Review the [icon attribution](docs/images/LICENSE.txt), font licenses in `public/` and `launch/assets/`, and the generated `dist/THIRD-PARTY.md`.
- Review the full Git history, branches, tags, release assets, Actions logs, recordings, issue and pull request history for private data or material that cannot be redistributed. Rotate any exposed credentials before launch.
- Run [the documented checks](docs/reference/README.md#verification) on a fresh checkout. Test the installation and [practice exercise](docs/quickstart.md) from the packed archive. Check the README on GitHub and npm in both themes.
- Review workflow permissions, branch and tag rules, forked PR handling, and the protected `npm` environment. Check the [contribution guide](CONTRIBUTING.md) and [security policy](SECURITY.md). Arrange a private reporting channel.
- After the visibility change, [enable GitHub private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository), verify the reporting link as a non-maintainer and revisit npm provenance. A visibility change does not require a release tag.

## Package compatibility

After `npm run build`, run `node scripts/pack.mjs` with an empty `release/` directory. The scoped archive contains the full app for older in-dashboard updaters. Keep `bin/foundry.js` and its version output compatible. The dev-factory launcher delegates to the exact Tiny Dept. version. Test all three with `GITHUB_REF="refs/tags/v$(node -p 'require("./package.json").version')" node scripts/publish.mjs --check` before tagging.

## Ship a release

1. Start on an up-to-date, clean `main` and run `npm ci`.
2. Choose an unused stable version higher than all three packages’ current `latest`. Run `node scripts/bump-release.mjs X.Y.Z` with the chosen version. This updates both manifests, the exact launcher dependency, the lockfile, and MCP examples.
3. Review `git diff`, run `npm run build && npm test`, commit the release changes and push to `main`.
4. From the reviewed commit, push just the release tag. This starts a real public release.

   ```sh
   tag="v$(node -p 'require("./package.json").version')"
   git tag -a "$tag" -m "Release $tag"
   git push origin "refs/tags/$tag"
   ```

5. Watch [Publish Tiny Dept.](https://github.com/obaid/tinydept/actions/workflows/publish.yml). Unit, browser and Docker checks must pass. A separate job installs and tests all three archives. Only the publish job can request an npm identity. It publishes Tiny Dept. first, verifies the public download against the archive’s SHA-512, then repeats for @obaidahmed/foundry and dev-factory. The last job runs all three `@latest` commands with fresh caches.

## If a job fails

Check the failed step and the registry before retrying. Registry updates can take several minutes. For transient failures, use **Re-run failed jobs** on the same run to keep the original archives. The publish step skips an already verified upload and refuses to replace different bytes or roll back a newer release. If the source needs changes, make a new release with a new version. Never move a release tag. If the workflow itself needs a fix before either upload and the package contents are unchanged, use a new tag with a numeric build suffix such as `v0.2.4+ci.1` on the corrected commit. This reruns all tests and publishes the original stable version.

## How authentication works

All three packages must trust GitHub Actions from `obaid/tinydept`, workflow `publish.yml`, environment `npm`, for publishing only. The environment accepts tags matching `v*.*.*`. The workflow also checks the exact stable version and ancestry on `main`. No npm login or npm secret is required for routine releases. If the repo, workflow filename or environment changes, update [npm trusted publishers](https://docs.npmjs.com/trusted-publishers/) for all three packages. npm provenance is disabled while the source repository is private.
