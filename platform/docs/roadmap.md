# Implementation roadmap

No dates. Each phase ends when its exit criteria pass.

| Phase | Scope | Exit criteria | Public release |
|---|---|---|---|
| 0 Foundation | architecture, schemas, types, validation, samples | samples validate; `npm run verify` passes | — |
| 1 V1.0 MVP (**done**) | IndexedDB, token editor, Component Studio, preview, docs, JSON, JSON Schema, TypeScript, DTCG and CSS exports | browser workflows pass | V1.0 |
| 2 Hardening | accessibility scan in CI, third-party DTCG check, golden export files | no findings | V1.0 |
| 3 Import | DTCG and structured JSON, then TypeScript and Storybook | unmapped items listed, never dropped | V1.1 |
| 4 Adapters and MCP | React and Vue adapters, local read-only MCP | generated code type-checks | V1.1 |
| 5 Distribution | registry, version diffing, GitHub, hosted docs and MCP | | V1.5 |
| 6 Collaboration | workspaces, governance, optional AI assistance | | V2.0 |
