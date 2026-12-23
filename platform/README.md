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

V2.0: the local product (authoring, import, export, registries, publishing) plus brands, health reports and optional AI assistance, with optional [cloud workspaces](docs/cloud.md), [collaboration](docs/collaboration.md) and test-mode billing. The cloud, billing and AI parts are tested against stand-ins only; see the [security review](docs/security-review.md). See also [brands and governance](docs/brands-and-governance.md), [AI](docs/ai.md), [integrations](docs/integrations.md) and [operations](docs/operations.md).

## Deployment

The root `npm run build` publishes this app under `/app/` of the website. See [deployment](docs/deployment.md).
