# tinydept.dev

This Cloudflare Worker serves the static launch site, field guide, film and downloadable CLI. The interactive office runs in the visitor’s browser. It uses a simulated issue. It has no GitHub connection or dashboard API.

## Build and test from the repository root

Use Node.js 24, npm, Git and a local Chrome installation or Playwright Chromium.

```sh
npm ci
npm ci --prefix website
npm run build
node scripts/direct.mjs
npm run build --prefix website
npm test --prefix website
```

`scripts/direct.mjs` starts from the npm file allowlist. It sets `tinydeptDirect` on the packaged manifest to turn off registry updates and writes the archive and SHA-256 file under `release/direct/`. Keep the archive URL versioned. Use a new version for changed builds. For a new release, add the tested archive filename and SHA-256 to `website/releases.json`. The predeploy check restores earlier downloads from the live site by checksum and refuses to replace shipped bytes. Keep an independent backup of the release files. The website build copies only public assets, including the launch film, into `website/dist`. It bundles the same chapters as the local app.

## Verify a pending approval across versions

With both CLIs installed, run the practice exercise from the root. It uses test providers and a disposable Git project. Substitute the two executable paths on your machine.

```sh
FOUNDRY_DOCS_CLI=/path/to/old/bin/foundry.js \
  TINYDEPT_UPGRADE_CLI=/path/to/new/bin/tinydept.js \
  node test/tutorial.mjs
```

## Deploy

Authenticate the Cloudflare CLI in the account that owns tinydept.dev. Verify the asset list and Worker configuration before sending traffic to the new release. From the repository root, run the dry run first.

```sh
npm run deploy --prefix website -- --dry-run
```

After reviewing the result, deploy and repeat the tests over HTTPS.

```sh
npm run deploy --prefix website
SITE_URL=https://tinydept.dev npm test --prefix website
```

Keep the domain on the static Worker. Never point it at a local dashboard or serve a checkout, .factory directory or staging archive directory as a website.
