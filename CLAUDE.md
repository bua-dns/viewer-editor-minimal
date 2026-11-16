# Viewer-Editor

Vue 3 + Vite app, offline (JSON/CSV files) or online against Strapi; admin CLIs in `build-tools/`.
Start with `README.md`; architecture and the *why* are in `docs/technical-documentation.md`.

## Commands

```bash
pnpm dev [--mode <project>]   # dev server; a project from ../viewer-editor-projects/<project>/
pnpm test                     # vitest run
pnpm lint                     # eslint .
pnpm build                    # generic build; CI runs lint, test and build
```

Use pnpm only (`pnpm-lock.yaml`); `npm install` creates a competing lockfile.

## Conventions

- Pure logic goes to `src/domain/` (no Vue, stores or network); Strapi access goes through
  `strapiFetchJson` / `probeStrapiEndpoint` in `src/services/strapiApi.js`.
- Tests live next to their module as `*.test.js`.
- UI texts are wording handles: `t('handle', 'Inline-Fallback')`, entries in `public/app-config/wording.json`.
- Docs and UI are German; code, comments, commit messages and the changelog are English.

## Documentation

| File | Reader |
|---|---|
| `README.md` | everyone: purpose, setup, links |
| `docs/how-to-use-this-tool.md` | people who use the app, and maintainers running the admin scripts |
| `docs/technical-documentation.md` | developers: structure, flows, decisions |
| `docs/conventions.md` | data formats and config keys (JSON/CSV, `config.fields`, replacements, mappings) |
| `docs/changelog.md` | user-facing change log, newest first |

Keep them in sync **in the same commit** as the code:

- Visible behaviour, UI labels, messages, CLI options or output → the manual (and the technical doc
  where the mechanism changes).
- Data format or config keys → `conventions.md` and the technical doc.
- Internal refactor that moves responsibilities → the technical doc only (chapter 3 lists every module).
- Every notable change → an entry in `docs/changelog.md`.

Each fact lives in one file; the others link to it. Verify statements against the code, never from memory.
