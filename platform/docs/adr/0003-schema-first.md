# 3. JSON Schema is the source of truth
Status: accepted

**Context.** The model is an open format; types and validator must not drift.
**Decision.** Hand-authored Draft 2020-12 schemas; TypeScript generated from them; a test fails when they differ. Ajv in strict mode.
**Consequences.** Other languages can use the format. Some TypeScript types are looser than the schema (conditional token values), so code validates before trusting. Schema ids are URNs until there is a domain to publish under.
