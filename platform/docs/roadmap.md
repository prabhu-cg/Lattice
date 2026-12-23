# Implementation roadmap

No dates. Each phase ends when its exit criteria pass.

| Phase | Scope | Exit criteria | Public release |
|---|---|---|---|
| 0 Foundation | architecture, schemas, types, validation, samples | samples validate; `npm run verify` passes | — |
| 1 V1.0 MVP (**done**) | IndexedDB, token editor, Component Studio, preview, docs, JSON, JSON Schema, TypeScript, DTCG and CSS exports | browser workflows pass | V1.0 |
| 2 V1.1 Import and intelligence (**done**) | six import adapters with review, derived documentation, React and Vue adapters, AI context export, local read-only MCP | fixture and browser tests pass | V1.1 |
| 3 Hardening | accessibility scan in CI, third-party DTCG check, live Figma check, generated components driven in a browser | no findings | V1.1 |
| 5 Distribution (**built**) | registry, versioning, packages, GitHub, documentation publishing, optional hosted MCP | unit, security and browser tests pass; still to check: a real GitHub repository and a deployed server | V1.5 |
| 6 Collaboration (**built**) | brands, governance, optional AI assistance, cloud workspaces, collaboration, test-mode billing | unit, database-rule and browser tests pass; still to check: a real Supabase project, Stripe sandbox and AI provider ([security review](security-review.md)) | V2.0 |
