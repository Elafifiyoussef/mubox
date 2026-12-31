# Mantine

Feishin wraps the Mantine components and hooks it uses under `src/shared/components/` and `src/shared/hooks/`. Feature code imports those wrappers (`/@/shared/...`), not `@mantine/*`.

## Default (most UI work)

1. Import from `/@/shared/components/...` and `/@/shared/hooks/...`.
2. Match callers and props already in use - the wrapper is the API.
3. Ordinary UI work needs no Mantine docs.

`@mantine/*` belongs only inside the wrapper modules (and a few shared theme/type utilities).

## When to open upstream docs

Reach for live Mantine docs **only** if you are:

- **Debugging a wrapper** - behavior/bug lives in `src/shared/components/*` or `src/shared/hooks/*` (or adjacent shared Mantine adapters), or
- **Adding a new wrapped** component or hook - introducing a new `/@/shared/...` re-export that did not exist.

Then:

1. Confirm **Mantine v9** in `package.json`.
2. Read the page for that item only, listed at https://mantine.dev/llms.txt.

## Repo theme notes

User-loadable desktop theme JSON and `mantineOverride`: `docs/CUSTOM_THEMES.md` - only when changing that behavior or theme-object shape.
