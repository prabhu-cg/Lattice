# Lattice platform

A local-first design-system model, validator and app. The marketing site is in `../website`.

Install and run from the repository root (see the root README):

```sh
npm install
npm run dev:app                                  # http://localhost:5180
npm run validate -- /path/to/file.lattice.json   # without a path: the sample project
```

## Layout

| Path | Contents |
|---|---|
| `schemas/1.0/` | JSON Schema 2020-12: the source of truth |
| `src/modules/` | The product modules, each with a public `index.ts` |
| `src/shared/` | Result type and safe JSON parsing |
| `src/app/` | The React app |
| `samples/acme/` | Button, Input and Card specifications with their tokens |
| `tests/` | Rules, security, migration, boundaries, performance budget |
| `docs/` | Architecture, data model, contracts, decisions, roadmap |

## Status

Phase 0 is complete. The app is an early preview: it opens, validates, browses and exports a project. It does not edit or save yet. See `docs/roadmap.md`.

## Deployment

The root `npm run build` publishes this app under `/app/` of the website.
