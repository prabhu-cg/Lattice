# 1. Modular monolith in one package
Status: accepted

**Context.** Twelve areas of responsibility, one small team, no server.
**Decision.** One package and one build; modules are folders with a public `index.ts` and an allowed-dependency table enforced by a test.
**Consequences.** Cheap refactoring and no workspace tooling. Publishing a module (for a CLI or MCP server) later means extracting it; the boundaries make that mechanical.
