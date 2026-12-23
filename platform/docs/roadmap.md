# Implementation roadmap

No dates. Each phase ends when its exit criteria pass.

| Phase | Scope | Exit criteria | Public release |
|---|---|---|---|
| 0 Foundation | architecture, schemas, types, validation, samples | samples validate; `npm run verify` passes | — |
| 1 Authoring | IndexedDB, create a system, token editor, Component Studio, undo | build the Button from empty, reload, nothing lost | V1.0 |
| 2 Output | preview renderer, Markdown, JSON Schema, DTCG, CSS | golden files; DTCG output accepted by a third-party tool | V1.0 |
| 3 Import | DTCG and structured JSON, then TypeScript and Storybook | unmapped items listed, never dropped | V1.1 |
| 4 Adapters and MCP | React and Vue adapters, local read-only MCP | generated code type-checks | V1.1 |
| 5 Distribution | registry, version diffing, GitHub, hosted docs and MCP | | V1.5 |
| 6 Collaboration | workspaces, governance, optional AI assistance | | V2.0 |

A small preview app (open, validate, browse, export) was added alongside Phase 0 so the website has something real to link to. It is not Phase 1: nothing can be edited or saved.
