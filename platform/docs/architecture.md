# Architecture

A modular monolith: one deployable static app, one package, hard internal boundaries. No backend, database, account, paid API or AI API.

## Modules

| # | Module | Responsibility | State |
|---|---|---|---|
| 1 | `workspace` | Projects and local persistence | contract |
| 2 | `foundations` | Colour, type, space and other foundations | grouping only |
| 3 | `tokens` | Indexing, aliases, modes, contrast | implemented |
| 4 | `studio` | Editing components | contract |
| 5 | `specification` | Model types, format version, migrations | implemented |
| 6 | `validation` | Schema and semantic rules | implemented |
| 7 | `preview` | Render a component from its specification | contract |
| 8 | `documentation` | Human-readable docs | contract |
| 9 | `import` | Bring data in | native files only |
| 10 | `export` | Write data out | canonical JSON only |
| 11 | `adapters` | Framework output | contract |
| 12 | MCP | Read-only access for agents | later phase, not scaffolded |

"Contract" means a typed interface and nothing that pretends to work.

## Dependency rules

```mermaid
graph TD
  app --> import & export & validation & tokens
  import --> validation
  validation --> tokens
  tokens --> specification
  documentation & adapters --> export
  export & workspace & studio & preview & foundations --> specification
```

A module imports another only through its `index.ts`, and only along these arrows. Modules never import `app`. `tests/architecture.test.ts` enforces this.

## Error handling

- Expected failures (bad file, unsupported version, storage conflict) return `Result` with a stable `code` and a message a person can act on.
- Problems in a specification are not errors in the program: validation returns a report of `Issue`s with a code, severity and JSON Pointer.
- Exceptions mean a bug. The app catches them at its root and keeps the loaded data exportable (Phase 1).

## Local persistence (Phase 1)

IndexedDB database `lattice`, version 1:

| Store | Key | Holds |
|---|---|---|
| `projects` | `workspaceId` | name, revision, updatedAt |
| `documents` | `[workspaceId, id]` | one record per design system, collection and component |
| `snapshots` | `[workspaceId, revision]` | whole bundle, last 10, written before migrations |

Saves are one transaction and compare `expectedRevision`, so a second tab cannot silently overwrite. Database upgrades change stores only; document formats are migrated by `specification`. Browsers may evict IndexedDB, so export stays the backup and the app will say so.

## Security boundaries

The only untrusted input is a file the user opens.

- All JSON enters through `parseJson`: 5 MB and depth 40 limits, `__proto__`, `constructor` and `prototype` rejected.
- Structural validation precedes any use. An invalid structure is never browsed.
- Specification text is rendered as text. No `dangerouslySetInnerHTML`, no `eval`, no dynamic code from documents.
- Remote `$ref`s are never fetched. Ajv only knows the bundled schemas.
- Previews (Phase 2) map known token properties to styles; documents cannot supply raw CSS or HTML.
- Nothing leaves the browser. No analytics.
- MCP (later) is read-only and local first.

## Performance budgets

| Operation | Budget | Enforced |
|---|---|---|
| Validate 300 components | 1.5 s | test |
| Open a typical project | 300 ms | manual |
| App JavaScript, gzipped | 150 KB | review at build |

Over 1,000 components, move validation to a Web Worker; the functions are already pure.

## Testing strategy

| Layer | What | When |
|---|---|---|
| Unit | every validation rule, tokens, parsing, migration | now |
| Contract | samples validate with no warnings; generated types match schemas; JSON round trip | now |
| Architecture | import boundaries, property/token map | now |
| Component | app interactions with Testing Library | Phase 1 |
| Persistence | IndexedDB adapter against `fake-indexeddb` | Phase 1 |
| Golden files | Markdown, DTCG and CSS exports | Phase 2 |
| End to end and accessibility | open, edit, export; axe | Phase 1 onward |
