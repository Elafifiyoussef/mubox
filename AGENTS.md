## What this is

mubox: a Windows music app, forked from Feishin. Paste YouTube, YouTube Music or Spotify links, and the songs are downloaded, tagged and played on your own PC.

This repo is the player. The backend is a second repo (`mubox-backend`), checked out next to this one in a folder named `mubox`. A new or changed endpoint usually needs a change in both.

- mubox screens: `src/renderer/features/mubox/` (its API client is in `api/`, its English texts in `i18n/en.ts`)
- the local app (starts Navidrome, the backend and the gateway): `src/main/features/core/local-library/`
- guided tours: `src/renderer/features/tours/`, see `docs/mubox/TOURS.md`

## Rules for any work

- No AI credit or mention. Never add a tool or assistant as author or co-author, no `Co-Authored-By` trailer or "Generated with" line, and do not name AI assistants in commits, pull requests, issues, comments, code or docs.
- Commit, push, tag, merge and release only when asked. Do not offer to commit or push.
- This repo is public. Keep local paths, names, email addresses and other personal details out of files and commit messages. Keep messages about security fixes neutral.
- Look before deleting or overwriting anything. Never touch a person's real music, profile or app data to test something.
- Check what already exists before building a mubox version of it.
- A comment that is wrong or useless is worse than no comment.
- Report what happened: a failing test is shown as failing, and what was not checked is said.
- In explanations, name the exact action ("copy the fixed code into the test copy", not "install") and explain a term the first time.

## General guidelines

- Never use the em dash "—". Use plain dash "-" instead.
- On an explicit commit request: `git add` the changes, run `pnpm lint:staged`, then commit. It lints only staged TS/TSX/CSS/SCSS via eslint+stylelint and auto-fixes; typecheck is not part of committing (CI runs it in `test.yml`). Do not stage or run it outside a commit request.

## Checks

- Tests: `node --test --experimental-strip-types <files>` on the `*.test.ts` files under `src/` and in `scripts/tests/`. Fix a bug with a test that fails first. CI does not run these, so run them yourself.
- Types: `pnpm typecheck`
- Lint: `pnpm lint-code` and `pnpm lint-styles`. If `resources/mubox-runtime/` is in the folder, lint-code fails on it: run eslint with `--ignore-pattern "resources/mubox-runtime/**"`.

## Testing the app

- Check a changed behaviour in the running app, not only in tests.
- Use a throwaway profile (`--user-data-dir`) with its own music folder and, in `config.json`, its own `local_gateway_port`. Delete both afterwards.
- On a new profile's setup screen the proposed folder is the real music folder: do not press Start. Call `window.api.localLibrary.setup` with a temporary folder.
- A built (not dev) run copies the old Feishin profile, whose downloads list holds absolute paths to real files. Give it a profile that already has a `config.json`, and never call `offline.removeAll()` or `offline.release()` without the keys of your own test entries.
- Keep DevTools closed (`ELECTRON_IS_DEV=0`); read errors over the debugging port.

## Releases

Stable versions only: the updater ignores alpha and beta. Tag the backend `vX.Y.Z` first, then set the same version in `package.json` here, commit, push and tag it. The tag starts `.github/workflows/release.yml`. Date the version's section in `CHANGELOG.md` first: the app shows that file and the release on GitHub only links to it. Publishing a release deletes the older ones (`keep-latest-release.yml`).

## Agent skills

### Issue tracker

Issues live as markdown under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

There is no `CONTEXT.md` or `docs/adr/` here: the decision records are in the backend repo's `docs/adr/`, and this repo's plans are in `docs/mubox/`. See `docs/agents/domain.md`.

### Architecture

Process boundaries (main / preload / renderer / remote / web, `window.api`, import rules): read `docs/agents/architecture.md` when crossing processes or builds.

### API

Server library data layer (controller, query keys, normalize): read `docs/agents/api.md` when adding or changing fetches, mutations, or backend mapping. Upstream OpenAPI links inside that doc - fetch only as a last resort when in-repo types/controllers are insufficient.

### Mantine

Wrapped UI lives under `/@/shared/components` and `/@/shared/hooks`. Read `docs/agents/mantine.md` only when debugging those wrappers or adding a new wrapped component/hook.

### Frontend

Renderer UI (imports, composition, CSS Modules, theme, i18n/icons/toasts/modals, Zustand): read `docs/agents/frontend.md` when writing or changing frontend UI, styles, or client state.

### Logging

App logging (renderer `logger` / main `log`): read `docs/agents/logging.md` when adding or changing diagnosable code paths - failures, fallbacks, engine/connection lifecycle.

### Commits

Conventional Commits + allowed scopes: read `docs/agents/commits.md` when writing a commit message. Enforced by commitlint in CI.

## Working mode

Ponytail (lazy senior / YAGNI ladder) on coding tasks. See the `ponytail` skill.

### UI rules for this fork

Never invent UI. Before building any control, menu, dialog or layout, find the existing one in the app and reuse it with its own components (`/@/shared/components`), spacing and look. Menus and nested menus: the shared `ContextMenu` parts (`Item`, `Submenu`, `SubmenuTarget`, `SubmenuContent`) opened through `ContextMenuController`, like the Play entry in `features/context-menu/actions/play-action.tsx`; not a new Mantine menu. If nothing fits, say so and ask before creating something new. Say what already exists before building a mubox version of it.
