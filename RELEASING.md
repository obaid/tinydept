# Releasing Foundry

A stable Git tag on a commit already in `main` releases **both** public npm packages. Branch pushes and pull requests only run checks. Keep access to push version tags and edit workflows limited to release maintainers.

## Before opening the repository

- Confirm the project license with the owner. Check the license file, both package manifests, the lockfile and both package archives. See [GitHub’s licensing guide](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository). Review the [icon attribution](docs/images/LICENSE.txt), font licenses in `public/` and `launch/assets/`, and the generated `dist/THIRD-PARTY.md`.
- Review the full Git history, branches, tags, release assets, Actions logs, recordings, issue and pull request history for private data or material that cannot be redistributed. Rotate any exposed credentials before launch.
- Run [the documented checks](docs/reference/README.md#verification) on a fresh checkout. Test the installation and [practice exercise](docs/quickstart.md) from the packed archive. Check the README on GitHub and npm in both themes.
- Review workflow permissions, branch and tag rules, forked PR handling, and the protected `npm` environment. Check the [contribution guide](CONTRIBUTING.md) and [security policy](SECURITY.md). Arrange a private reporting channel.
- After the visibility change, [enable GitHub private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository), verify the reporting link as a non-maintainer and revisit npm provenance. A visibility change does not require a release tag.

## Ship a release

1. Start on an up-to-date, clean `main` and run `npm ci`.
2. Choose an unused stable version higher than both packages’ current `latest`. Run `node scripts/bump-release.mjs X.Y.Z` with the chosen version. This updates both manifests, the exact launcher dependency, the lockfile, and MCP examples.
3. Review `git diff`, run `npm run build && npm test`, commit the release changes and push to `main`.
4. From the reviewed commit, push just the release tag. This starts a real public release.

   ```sh
   tag="v$(node -p 'require("./package.json").version')"
   git tag -a "$tag" -m "Release $tag"
   git push origin "refs/tags/$tag"
   ```

5. Watch [Publish Foundry](https://github.com/obaid/foundry/actions/workflows/publish.yml). Unit, browser and Docker checks must pass. A separate job installs and tests both archives. Only the publish job can request an npm identity. It publishes Foundry first, verifies the public download against the archive’s SHA-512, then repeats for dev-factory. The last job runs both `@latest` commands with fresh caches.

## If a job fails

Check the failed step and the registry before retrying. Registry updates can take several minutes. For transient failures, use **Re-run failed jobs** on the same run to keep the original archives. The publish step skips an already verified upload and refuses to replace different bytes or roll back a newer release. If the source needs changes, make a new release with a new version. Never move a release tag. If the workflow itself needs a fix before either upload and the package contents are unchanged, use a new tag with a numeric build suffix such as `v0.2.4+ci.1` on the corrected commit. This reruns all tests and publishes the original stable version.

## How authentication works

Both packages trust GitHub Actions from `obaid/foundry`, workflow `publish.yml`, environment `npm`, for publishing only. The environment accepts tags matching `v*.*.*`. The workflow also checks the exact stable version and ancestry on `main`. No npm login or npm secret is required for routine releases. If the repo, workflow filename or environment changes, update [npm trusted publishers](https://docs.npmjs.com/trusted-publishers/) for both packages. npm provenance is disabled while the source repository is private.
