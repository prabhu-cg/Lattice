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
| `property.required-default`, `variant.incomplete` | warning |
| `accessibility.{contrast,focus-visible}` | error |
| `accessibility.contrast-unchecked` (non-sRGB or translucent) | warning |
| `dependency.{range,missing,version,cycle}` | error |
| `dependency.optional-missing` | warning |
| `example.{unknown-property,value,unknown-slot,missing-property,missing-slot}` | error |

Codes are public: never reuse one with a new meaning.

Passing validation does not prove a component is accessible. It proves the declared requirements are complete and consistent.

## Import

`openProject(text)` parses safely, migrates, checks the kind and validates. It returns a report always, and the bundle only when the structure is valid.

Foreign importers (Phase 3) implement `Importer` and must return every item they could not map in `unmapped`.

## Export

`Exporter.export(bundle)` returns files (`name`, `mediaType`, `contents`) and never writes to disk; the app saves them with browser file APIs. Implemented: `lattice-json`, which round-trips exactly. Planned: JSON Schema of component props, Markdown, DTCG, CSS custom properties.
