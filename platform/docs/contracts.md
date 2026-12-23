# Contracts

## Validation

`validateDocument(input, kind)` checks structure. `validateProject(bundle)` checks structure, then the rules below if the structure holds.

Guarantees: deterministic and ordered (errors first, then by path), pure, no network. `valid` is false only for errors.

| Code | Severity |
|---|---|
| `schema.<keyword>` | error |
| `id.duplicate`, `reference.{missing,token,part,state,component}` | error |
| `token.{default-mode,duplicate-path,path-is-group,no-default,unknown-mode,type-mismatch,alias-missing,alias-cycle,alias-type-mismatch}` | error |
| `component.duplicate-name`, `variant.{property,value}`, `state.{property,announcement}`, `responsive.no-condition` | error |
| `property.{default-not-allowed,default-out-of-range}` | error |
| `property.required-default`, `variant.incomplete`, `token.naming`, `token.tier` | warning |
| `accessibility.{contrast,focus-visible}` | error |
| `accessibility.contrast-unchecked` (non-sRGB or translucent) | warning |
| `dependency.{range,missing,version,cycle}` | error |
| `dependency.optional-missing` | warning |
| `example.{unknown-property,value,unknown-slot,missing-property,missing-slot}` | error |

Codes are public: never reuse one with a new meaning.

Passing validation does not prove a component is accessible. It proves the declared requirements are complete and consistent.

## Import

`readDocument(text, fileName)` parses JSON or YAML under the same limits. `openValue` migrates and validates a project, returning the bundle only when the structure is valid. `readComponent` and `addComponent` take a single component and refuse one that would add an error or replace an existing component.

Foreign sources implement `Adapter { id, label, accept, help, read(files, now): Draft }`. `analyse(draft, bundle)` reports findings and suggests a decision for each entity; `commit(draft, bundle, decisions)` returns a new bundle, or nothing if the choices would add a schema, id, reference or alias error. Other new problems are returned as notes. See [import](import.md).

## Framework adapters

`FrameworkAdapter { framework, label, generate(bundle, componentId): Result<ExportFile[]> }`. The first file is the component. See [adapters](adapters.md).

## Context and MCP

`exportContext(bundle)` returns `AGENTS.md`, `DESIGN.md`, `COMPONENTS.md`, per-component Markdown, component and project JSON, and DTCG files, or nothing when the project has errors. The MCP tools are listed in [MCP](mcp.md); their names are public.

## Export

`exportProject` and `exportComponent` validate first and return `Result`; with errors they produce nothing. A component export ignores errors in other components. Outputs: project JSON (round-trips exactly), component JSON, props JSON Schema (2020-12), TypeScript props, Markdown, DTCG per theme with ids in `$extensions["com.lattice"]`, and CSS custom properties.
