# tinydept.dev

This Cloudflare Worker serves the static launch site, field guide, film and downloadable CLI. The interactive office runs in the visitor’s browser. It uses a simulated issue. It has no GitHub connection or dashboard API.

The primary **See how it works** button opens the 36-second video. Its four preview frames come from `launch/Tiny-Dept-Launch.mp4`. The page loads the full video only when someone opens it. The player buffers the short MP4 into an object URL because the static host can ignore byte ranges. Closing the dialog cancels loading and frees the URL. The browser test checks seeking in both directions. **Try demo** starts the interactive example.

If you replace the film, update the duration in `main.jsx` and `test.mjs`. Choose four representative frames and regenerate the preview from the repository root with FFmpeg.

```sh
ffmpeg -i launch/Tiny-Dept-Launch.mp4 -vf "select='eq(n,178)+eq(n,310)+eq(n,440)+eq(n,901)',scale=176:99:flags=lanczos,tile=1x4" -frames:v 1 -c:v libwebp -quality 89 website/film-frames.webp
```

## Product tour

The [layout check](https://tinydept.dev/#layout-check) recreates a controlled CRM test at 1024px. The before and after views use measured room for the selected label. The example uses HTML and CSS so no private project files, recordings or credentials are served. Keep the measurements consistent with the field test and test both states on phones and desktops.

The [test suites example](https://tinydept.dev/#test-suites) uses the Relay heading and syntax checks. Visitors can compare Required, Advisory and Off, then switch between the original and corrected revision. The results are illustrative. The page runs no commands.

The shift example compares Observe and Coordinate on the same two tasks. Coordinate assumes supplemental checks are enabled. All copy is illustrative. The example never dispatches work. The expandable behavior check below the field test shows how an owner can save the lesson for future runs. Keep both links pointed at the shifts chapter.

The nine tour stops use dashboard screenshots of illustrative Relay runs with simulated providers. The historical field test below the tour is separate. Capture only a disposable project, without private paths, credentials or customer data. Update the desktop and mobile WebP pairs in `docs/images` together. Keep dimensions in [GuideScreen](../src/GuideScreen.jsx) in sync. The site, in-app guide and exported Markdown share these examples. Check each link against a real guide heading.

## Share previews

Run `npm run cards --prefix website` after changing the artwork in `social.mjs`. Check both generated PNGs at phone size and commit them. The build injects canonical URLs, Open Graph and X metadata into the initial HTML of every chapter and the homepage. The original /office.png URL resolves to the new preview. The website tests compare the film and card bytes with the build and visit every page with JavaScript disabled.

## Maintain the agent guides

Edit the three setup prompts in [the agent setup chapter](../docs/agent-setup.md) and mirror the fenced examples in the [project README](../README.md#set-up-with-your-agent). The documentation test checks that they match. The landing page and plain-text downloads read the chapter directly.

Register new chapters in [the shared navigation](../src/guideContent.js). The build generates a Markdown alternative for each page, the topic index at `/llms.txt`, the complete guide at `/llms-full.txt`, and the three prompts at `/prompts/local.txt`, `/prompts/vps.txt` and `/prompts/team.txt`. The dashboard uses bundled Markdown so users can copy instructions from their installed version offline.

## Build and test from the repository root

Use Node.js 24, npm, Git and a local Chrome installation or Playwright Chromium.

```sh
npm ci
npm ci --prefix website
npm run build
npm run build --prefix website
npm test --prefix website
```

The install button copies `npx tinydept`. Check that the npm version is public before deploying. The original 0.3.0 archive and its checksum stay available for existing MCP clients. The build and predeploy check use the local copy in `release/direct/` when it matches `website/releases.json`. Otherwise they restore the original from the live site by checksum. Keep an independent backup of that archive.

## Verify a pending approval across versions

With both CLIs installed, run the practice exercise from the root. It uses test providers and a disposable Git project. Substitute the two executable paths on your machine.

```sh
FOUNDRY_DOCS_CLI=/path/to/old/bin/foundry.js \
  TINYDEPT_UPGRADE_CLI=/path/to/new/bin/tinydept.js \
  node test/tutorial.mjs
```

## Factory Playbooks

The website builds the series at `/playbooks`. Each entry in `playbooks/catalog.mjs` selects a Markdown story under `playbooks/stories`. Choose **Practical guide** for a proposed workflow. Reserve **Field report** for a supervised trial that records what was tested, how people intervened and what remained unverified.

The build derives the example YAML from the same starter that ships with the CLI and validates it with the server schema. Stage grants, external connections, preview commands and credentials stay outside the examples. The static HTML, standalone Markdown and agent indexes come from the same content. Social drafts in `launch/editorial` and local recordings are outside the site build.

After a title, artwork or catalog change, run `node website/playbooks/cards.mjs` from the repository root. Review the resulting 1200 × 630 images. Run `npm run build --prefix website` and `npm test --prefix website`. The browser checks cover the links, files, copy actions, filters, responsive layouts and both keyboard paths in the Relay recreation.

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

Keep the domain on the static Worker. Never point it at a local dashboard or serve a checkout, `.tinydept/` or `.factory/` directory or staging archive directory as a website.
