# Architecture

A modular monolith: one deployable static app, one package, hard internal boundaries. The app needs no backend, database, account, paid API or AI API. An optional self-run server serves published releases.

## Modules

| # | Module | Responsibility | State |
|---|---|---|---|
| 1 | `workspace` | Projects and local persistence | implemented |
| 2 | `foundations` | Colour, type, space and other foundations | starter set and token edits |
| 3 | `tokens` | Indexing, aliases, modes, contrast | implemented |
| 4 | `studio` | Templates and component edits | implemented |
| 5 | `specification` | Model types, format version, migrations | implemented |
| 6 | `validation` | Schema and semantic rules | implemented |
| 7 | `preview` | Render a component from its specification | implemented |
| 8 | `documentation` | Human-readable docs and derived guidance | Markdown |
| 9 | `import` | Bring data in | DTCG, Lattice, Storybook, TypeScript, CSS, Figma; review and commit |
| 10 | `export` | Write data out | JSON, JSON Schema, TypeScript, Markdown, DTCG, CSS |
| 11 | `adapters` | Framework output | React and Vue |
| 12 | `context` | Read-only queries and the AI context export | implemented |
| 13 | `registry` | Immutable releases, versions, comparison, resolution, local store | implemented |
| 14 | `publishing` | Documentation site | implemented |
| 15 | `packages` | Export packages and manifests | implemented |
| 16 | `github` | Optional repository import and export | implemented |

`src/mcp/` is a second entry point beside the app: a local stdio server that answers from `context`. `src/server/` is a third: the optional [hosted service](hosted-mcp.md), using the same tools over registry files.

## Dependency rules

```mermaid
graph TD
  app --> import & export & documentation & preview & studio & foundations & workspace & validation
  import & export --> validation
  validation & preview --> tokens
  studio & workspace --> foundations
  foundations & export --> tokens
  tokens --> specification
  import --> studio & foundations & tokens
  adapters --> export
  context --> adapters & documentation & export & validation
  app --> adapters & context
  mcp --> context & import
  app --> registry & publishing & packages & github
  registry --> validation
  publishing --> documentation & export & registry
  packages --> publishing & context & adapters & registry
  github --> export & registry
  server --> mcp & packages & publishing & registry
```

A module imports another only through its `index.ts`, and only along these arrows. Modules never import `app` or `mcp`. `tests/architecture.test.ts` enforces the exact table.

## Error handling

- Expected failures (bad file, unsupported version, storage conflict) return `Result` with a stable `code` and a message a person can act on.
- Problems in a specification are not errors in the program: validation returns a report of `Issue`s with a code, severity and JSON Pointer.
- Exceptions mean a bug. The app catches them at its root and keeps the loaded data exportable (Phase 1).

## Local persistence

IndexedDB database `lattice`, version 1: `projects` (one record per project: summary fields and the whole bundle) and `backups` (the original of anything migrated). Saves are one transaction comparing `expectedRevision`, so a second tab cannot silently overwrite. See ADR 9. Browsers may evict IndexedDB, so export is the backup and the app says so.

## Security boundaries

The untrusted inputs are files the user chooses, API responses from Figma and GitHub when asked for, and requests to the optional server. Imported source code is parsed, never run; imported CSS is read, never applied.

- All JSON, and YAML after conversion, passes through `parseJson`: 5 MB and depth 40 limits, `__proto__`, `constructor` and `prototype` rejected.
- Structural validation precedes any use. An invalid structure is never browsed.
- Specification text is rendered as text. No `dangerouslySetInnerHTML`, no `eval`, no dynamic code from documents.
- Remote `$ref`s are never fetched. Ajv only knows the bundled schemas.
- Previews map known token properties to styles; documents cannot supply raw CSS or HTML.
- Nothing leaves the browser except a Figma read or GitHub connection the user starts, each sending their token only to that service. Tokens are not stored. No analytics.
- Registry files are schema-checked and every release is verified against its hash. Published releases cannot be changed through the store, import or GitHub export.
- The server is closed without tokens and isolates workspaces; see [its security model](hosted-mcp.md#security-model).
- Figma files may be up to 40 MB and depth 200; other JSON keeps the limits above.
- MCP is local, read-only, and reads only the paths it was started with.

## Performance budgets

| Operation | Budget | Enforced |
|---|---|---|
| Validate 300 components | 1.5 s | test |
| Open a typical project | 300 ms | manual |
| App JavaScript, gzipped | 180 KB (172 KB on first load; import parsers (98 KB), YAML and zip load on demand) | review at build |

Over 1,000 components, move validation to a Web Worker; the functions are already pure.

## Testing strategy

| Layer | What |
|---|---|
| Unit | validation rules, tokens, parsing, migration, templates, edits, preview, exporters, import adapters and review, guidance, context export |
| Generated code | React type-checked and rendered, Vue compiled and rendered, for every template |
| MCP | tools called in memory, over stdio and over HTTP |
| Security | server authentication, isolation, scopes, limits, audit; GitHub overwrite rules; site escaping; release immutability |
| Persistence | IndexedDB repository against `fake-indexeddb` |
| Contract | samples and demo validate; generated types match schemas; round trips |
| Architecture | import boundaries, property/token map |
| Browser | critical workflows on the production build in Chrome, failing on any console error |

Not yet covered: automated accessibility scanning, and a third-party DTCG tool reading the token export.
