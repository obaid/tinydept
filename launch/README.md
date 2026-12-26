# Tiny Dept. launch film

[Watch From backlog to review](./Tiny-Dept-Launch.mp4) · 36 seconds · 1080p · 30 fps · stereo

The film follows a ticket from an issue queue to a human review. It works with sound off. The last frame points to [tinydept.dev](https://tinydept.dev), where you can copy the install command.

For a second, personal walkthrough, use the [75-second recording plan](WALKTHROUGH.md).

## Edit the film

Run these commands from the repository root with Node.js 24 and FFmpeg available.

```sh
cd launch
npm ci
npm run dev
```

Open the Studio link printed by the command. The film has its own dependencies and stays outside the Tiny Dept. npm package. Edit a scene in `compositions/`. The scene order, timing, typefaces and colors live in `index.html`. The [director’s notes](./SPEC.md) describe the cuts and timing.

```sh
npm run check
npm run render
npx --yes hyperframes@0.10.49 preview --stop
```

The render command replaces `Tiny-Dept-Launch.mp4`. The included score is ready to use. To rebuild it with Python 3, NumPy and FFmpeg, run the following from this directory.

```sh
python3 score.py | ffmpeg -y -i pipe:0 -af 'loudnorm=I=-15:TP=-1.7:LRA=9' -ar 48000 -b:a 256k assets/press.mp3
```

## What’s on screen

* **Product footage** uses the 0.8.0 UI in disposable projects with test providers. The office clip comes from `test/office-browser.mjs`. The model control and tablet controls come from `test/browser.mjs` and `test/verification.integration.mjs`. The GitHub thread illustrates the approval command. The ticket labels condense the [Relay tasks](../docs/relay.md).
* **Field test results** come from a separate supervised run on a web app. Ten GitHub issues produced ten draft PRs. The 98 tests ran against the combined changes. The count does not imply any PR was merged.
* **Artwork and sound** use Tiny Dept.’s mark, the Scout, Patch and Lens sprites from [AgentAvatar](../src/AgentAvatar.jsx), and an original 120 BPM score called *Press*. Font licenses are included in `assets/`.
