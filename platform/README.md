# Lattice platform

A local-first component studio for design systems. The marketing site is in `../website`.

Install and run from the repository root (see the root README):

```sh
npm install
npm run dev:app                                  # http://localhost:5180
npm run test:e2e                                 # browser tests; needs Google Chrome
npm run validate -- /path/to/file.lattice.json   # without a path: the sample project
```

## Layout

| Path | Contents |
|---|---|
| `schemas/1.1/` | JSON Schema 2020-12: the source of truth |
| `src/modules/` | The product modules, each with a public `index.ts` |
| `src/shared/` | Result type and safe JSON parsing |
| `src/app/` | The React app |
| `samples/demo.lattice.json` | The demo system (`node scripts/build-demo.ts`) |
| `samples/acme/` | Small fixture used by tests |
| `e2e/` | Browser workflow tests |
| `tests/` | Rules, security, migration, boundaries, performance budget |
| `docs/` | [User guide](docs/user-guide.md), [deployment](docs/deployment.md), architecture, data model, contracts, decisions, roadmap |

## Status

V1.0 MVP: create or import a system, edit tokens and components, preview, validate, document and export. Not yet: foreign imports, code generation, MCP. See [the roadmap](docs/roadmap.md).

## Deployment

The root `npm run build` publishes this app under `/app/` of the website. See [deployment](docs/deployment.md).
