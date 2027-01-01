# Releasing Tiny Dept.

The [first direct download](https://tinydept.dev/v0.3.0.tgz) stays available for existing installs and MCP clients. It carries a `tinydeptDirect` flag that disables registry updates. Keep its original bytes and digest intact. See the [website procedure](website/README.md).

A stable Git tag on a commit already in `main` releases **only `tinydept`**. Branch pushes and pull requests only run checks. Keep access to push version tags and edit workflows limited to release maintainers.

## Public repository checks

- Keep the [personal use license](LICENSE), [usage guide](docs/license.md) and [website copy](https://tinydept.dev/license.txt) in sync. The package manifest and lockfile reference the root license. Check that the release archive includes it unchanged. See [GitHub’s licensing guide](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository). Review the [icon attribution](docs/images/LICENSE.txt), font licenses in `public/` and `launch/assets/`, and the generated `dist/THIRD-PARTY.md`.
- Review the full Git history, branches, tags, release assets, Actions logs, recordings, issue and pull request history for private data or material that cannot be redistributed. Rotate any exposed credentials before launch.
- Run [the documented checks](docs/reference/README.md#verification) on a fresh checkout. Test the installation and [practice exercise](docs/quickstart.md) from the packed archive. Check the README on GitHub and npm in both themes.
- Review workflow permissions, branch and tag rules, forked PR handling, and the protected `npm` environment. Check the [contribution guide](CONTRIBUTING.md) and [security policy](SECURITY.md). Arrange a private reporting channel.
- Keep [GitHub private vulnerability reporting enabled](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository) and verify the [reporting link](https://github.com/obaid/tinydept/security/advisories/new) as a non-maintainer.

## Package compatibility

The checkout uses the private package name `tinydept-source` so old `dev-factory` links cannot shadow the npm release. The pack script stages npm’s file allowlist in a temporary directory, sets the public name there and leaves the source manifest untouched. Running `npm pack` alone produces a private development archive.

`@obaidahmed/foundry` and `dev-factory` are deprecated. Keep their existing versions available for pinned clients. The final release of each is 0.3.3. Keep `compat/` private and frozen and preserve the CLI entry points for existing links. Direct users to the [upgrade guide](docs/setup.md#upgrade-an-existing-project).

After building, run the following dry run before tagging. The workflow selects the exact `release/tinydept-X.Y.Z.tgz` archive for the tag.

```sh
node scripts/pack.mjs
GITHUB_REF="refs/tags/v$(node -p 'require("./package.json").version')" node scripts/publish.mjs --check
```

## Ship a release

1. Start on an up-to-date, clean `main` and run `npm ci`.
2. Choose an unused stable version higher than `npm view tinydept@latest version`. Run `node scripts/bump-release.mjs X.Y.Z` with the chosen version. This updates the source manifest, lockfile and MCP examples.
3. Review `git diff`, run `npm run build && npm test`, commit the release changes and push to `main`.
4. From the reviewed commit, push just the release tag. This starts a real public release.

   ```sh
   tag="v$(node -p 'require("./package.json").version')"
   git tag -a "$tag" -m "Release $tag"
   git push origin "refs/tags/$tag"
   ```

5. Watch [Publish Tiny Dept.](https://github.com/obaid/tinydept/actions/workflows/publish.yml). Unit, browser and Docker checks must pass. A separate job installs and tests the archive. Only the publish job can request an npm identity. It publishes `tinydept` and verifies the public download against the archive’s SHA-512. The last job checks `npx --yes tinydept@latest --version` with a fresh cache.

## If a job fails

Check the failed step and the registry before retrying. Registry updates can take several minutes. For transient failures, use **Re-run failed jobs** on the same run to keep the original archive. The publish step skips an identical upload and refuses to replace different bytes or roll back a newer release. If the source needs changes, make a new release with a new version. Never move a release tag. If the workflow itself needs a fix before upload and the package contents are unchanged, use a new tag with a numeric build suffix such as `v0.3.4+ci.1` on the corrected commit. This reruns all tests and publishes the original stable version.

## How authentication works

Configure the [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/) for `tinydept` with GitHub Actions from `obaid/tinydept`, workflow `publish.yml`, environment `npm`, for publishing only. The environment accepts tags matching `v*.*.*`. The workflow also checks the exact stable version and ancestry on `main`. No npm login or npm secret is required for routine releases. If the repo, workflow filename or environment changes, update that trusted publisher. The publish script currently disables npm provenance.
