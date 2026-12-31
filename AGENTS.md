# AGENTS.md

The rules for working on this repository, for people and coding assistants alike.

## What this is

mubox: a Windows music app, forked from Feishin. Paste YouTube, YouTube Music or Spotify links, and the songs are downloaded, tagged and played on your own PC.

This repository is the player. The backend is a second repository, `mubox-backend`. A new or changed endpoint usually needs a change in both.

- mubox screens: `src/renderer/features/mubox/` (its API client is in `api/`, its English texts in `i18n/en.ts`)
- the local app, which starts Navidrome, the backend and the gateway: `src/main/features/core/local-library/`
- guided tours: `src/renderer/features/tours/`, see `docs/mubox/TOURS.md`
- plans: `docs/mubox/`. Decision records are in the backend's `docs/adr/`.

## Setup

pnpm is the package manager; its version is in `package.json`.

```
pnpm install
pnpm dev
```

The local library also needs:

1. `mubox-backend` cloned next to this repository into a folder named `mubox` (so this repository needs a folder with another name)
2. its runtime, built there with `python packaging/desktop/build_runtime.py` (`MUBOX_RUNTIME_DIR` points at one somewhere else)
3. Navidrome, fetched here with `pnpm fetch:navidrome`

`pnpm dev` then runs the backend straight from that folder's source. Without these files it can only connect to a server. `pnpm package:win:pr` builds the installer.

## Rules for any work

- No AI credit or mention. Never add a tool or assistant as author or co-author, no `Co-Authored-By` trailer or "Generated with" line, and do not name AI assistants in commits, pull requests, issues, comments, code or docs.
- Commit, push, tag, merge and release only when asked. Do not offer to commit or push.
- This repository is public. Keep local paths, names, email addresses and other personal details out of files and commit messages. Keep messages about security fixes neutral.
- Look before deleting or overwriting anything. Never test on anyone's real music, profile or app data.
- Report what happened: a failing test is shown as failing, and what was not checked is said.
- Say exactly what an action does ("copy the fixed code into the test copy", not "install") and explain a term the first time.
- Never use the em dash. Use a plain dash "-".

## Writing code

- Understand the code a change touches, then write the least that works. Does it need to exist? Is it already in the codebase? Does the language, the platform or an installed dependency already do it? Only then write it.
- Fix a bug where every caller passes, not only where it was reported.
- Add no abstraction, option or dependency that nothing needs yet.
- Comments: write them the way the code around them does. Short plain English, `/** */` above a function or type, `//` beside a line. Say why, or what the code cannot say. A wrong or useless comment is worse than none.

## UI

Never invent UI. Before building any control, menu, dialog or layout, find the existing one in the app and reuse it with its own components (`/@/shared/components`), spacing and look. Menus and nested menus use the shared `ContextMenu` parts (`Item`, `Submenu`, `SubmenuTarget`, `SubmenuContent`) opened through `ContextMenuController`, like the Play entry in `features/context-menu/actions/play-action.tsx`, not a new Mantine menu. Say what already exists before building a mubox version of it, and ask before creating something new.

## Checks

- Tests: `node --test --experimental-strip-types $(git ls-files "*.test.ts" "*.test.mts" "*.test.mjs")`. Fix a bug with a test that fails first. The release workflow runs the tests; the Test workflow does not, so run them yourself.
- Types: `pnpm typecheck`
- Lint: `pnpm lint-code` and `pnpm lint-styles`. Once `resources/mubox-runtime/` exists (after `pnpm fetch:runtime`), lint-code fails on it; use `pnpm exec eslint --max-warnings=0 . --ignore-pattern "resources/mubox-runtime/**"`.

## Trying a change in the app

- Check a changed behaviour in the running app, not only in tests.
- Use a throwaway profile: `pnpm exec electron-vite dev -- --user-data-dir=<empty folder>`. A dev run adds `-dev` to the folder's name. In its `config.json`, give it its own `local_gateway_port`, so it does not share one with an installed mubox.
- On a new profile's setup screen the proposed folder is the real music folder. Do not press Start on it: choose an empty folder, or call `window.api.localLibrary.setup` with one.
- A build (not a dev run) copies an existing Feishin profile, with its servers and settings, into a profile that has no `config.json`. Give a test build a profile that already has one.
- `ELECTRON_IS_DEV=0` keeps a dev run from opening DevTools.

## Commits

Read `docs/agents/commits.md` before writing a commit message, and look at `git log`.

When a commit is asked for: `git add` the changes, run `pnpm lint:staged`, then commit. It lints and fixes only the staged TS, TSX, CSS and SCSS files. Do not stage or run it otherwise.

## Releases

Stable versions only: the updater ignores alpha and beta.

1. Tag the backend `vX.Y.Z`.
2. Here: set that version in `package.json`, date its section in `CHANGELOG.md` (the app shows this file), commit, push, then tag and push `vX.Y.Z`. The tag starts `.github/workflows/release.yml`.
3. Try the installer from the draft release, then publish it. Publishing deletes the older releases (`keep-latest-release.yml`).

## Guides

Read the one that fits the work.

| Guide | When |
| --- | --- |
| `docs/agents/architecture.md` | crossing main, preload, renderer, remote or web, or touching `window.api` |
| `docs/agents/frontend.md` | writing UI, styles, texts or client state |
| `docs/agents/mantine.md` | debugging or adding a shared Mantine wrapper |
| `docs/agents/api.md` | adding or changing how music servers are queried |
| `docs/agents/logging.md` | adding or changing logging |
| `docs/agents/commits.md` | writing a commit message |
