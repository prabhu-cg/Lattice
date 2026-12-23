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
| `src/mcp/` | Optional local MCP server |
| `src/server/` | Optional self-run server: hosted MCP, documentation, packages |
| `scripts/registry.ts` | Registry command line |
| `samples/demo.lattice.json` | The demo system (`node scripts/build-demo.ts`) |
| `samples/acme/` | Small fixture used by tests |
| `e2e/` | Browser workflow tests |
| `tests/` | Rules, security, migration, boundaries, performance budget |
| `docs/` | [User guide](docs/user-guide.md), [deployment](docs/deployment.md), [import](docs/import.md), [adapters](docs/adapters.md), [MCP](docs/mcp.md), [1.1 migration](docs/migration-1.1.md), [registry](docs/registry.md), [GitHub](docs/github.md), [publishing](docs/publishing.md), [server](docs/hosted-mcp.md), [1.5 migration](docs/migration-1.5.md), architecture, data model, contracts, decisions, roadmap |

## Status

V1.1 plus V1.5 distribution: registries with immutable versioned releases, packages, documentation publishing, optional GitHub integration and an optional self-run server. Not yet tried against a real Figma account, a real GitHub repository or a deployed server. See [the roadmap](docs/roadmap.md).

## Deployment

The root `npm run build` publishes this app under `/app/` of the website. See [deployment](docs/deployment.md).
