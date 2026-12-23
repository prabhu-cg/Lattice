# Canonical data model

Schemas in `schemas/1.1/` are normative. TypeScript types in `src/modules/specification/generated.ts` are generated from them.

## Relationships

```mermaid
erDiagram
  Workspace ||--o{ DesignSystem : "designSystemIds"
  DesignSystem }o--o{ TokenCollection : "tokenCollectionIds"
  DesignSystem }o--o{ Component : "componentIds"
  TokenCollection ||--|{ Token : contains
  Token }o--o| Token : "alias ref"
  Component ||--|{ AnatomyPart : contains
  Component ||--o{ ComponentProperty : contains
  Component ||--o{ ComponentVariant : contains
  ComponentVariant }o--|| ComponentProperty : "propertyId"
  Component ||--o{ ComponentState : contains
  Component ||--o{ ComponentSlot : contains
  ComponentSlot }o--|| AnatomyPart : "partId"
  Component ||--o{ ComponentEvent : contains
  Component ||--|| ComponentAccessibility : contains
  Component ||--o{ ComponentImplementation : contains
  Component ||--o{ ComponentDependency : contains
  Component ||--|| ComponentDocumentation : contains
  ComponentDependency }o--|| Component : "componentId + range"
```

Documents (Workspace, DesignSystem, TokenCollection, Component) reference each other by id and never embed one another. A **Bundle** carries them together for files.

Inside a component, variants take their allowed values from the property they point at, style bindings name a token and never copy its value, and contrast requirements name tokens so the ratio is computed.

## Identity

Ids are `<prefix>_<slug>`, unique across a project, and never change. Names and token paths may change freely.

`wsp` workspace, `dsy` design system, `col` collection, `mod` mode, `tok` token, `cmp` component, `part`, `prop`, `var`, `state`, `slot`, `evt`, `a11y`, `impl`, `dep`, `doc`, `ex`.

## Versioning

Three separate things:

1. **Format version** (`schemaVersion`, on every document): the shape of the JSON. Changes only with the schemas.
2. **Content version**, per entity:

| Entity | Strategy |
|---|---|
| Workspace | integer `revision`, incremented on each save |
| DesignSystem, TokenCollection, Component | SemVer `version` |
| Token, ComponentProperty, ComponentVariant | part of the parent's version; `since` records when added, `deprecated` when retired |
| Mode, AnatomyPart, State, Slot, Event, Accessibility, Implementation, Dependency, Documentation, Example | parent's version only |

3. **Lifecycle** (`status`): draft, review, stable, deprecated.

SemVer for components: removing or renaming a property, value, slot or event, or making one required, is major. Adding an optional one is minor. Text and styling fixes are patch. Automated diffing arrives in Phase 5.

## Tokens

Value shapes follow the [DTCG 2025.10 format](https://www.designtokens.org/tr/2025.10/format/) (a Community Group report, not a W3C standard): colour objects, `px`/`rem` dimensions, `ms`/`s` durations. This keeps the future export lossless.

Differences, by design:

- Aliases are `{ "ref": "tok_id" }`, not `{group.token}`, so renaming never breaks them. Export rewrites them to paths.
- A token holds one value per mode. A missing mode falls back to the collection's default.
- Composite values (shadow, typography, border) are literal in 1.x; they cannot alias inside.

## Schema migration

- `schemaVersion` is read before anything else. Newer major versions are refused with a clear message.
- Each migration is a pure `from → to` function, chained until current, then validated.
- Additive changes are a minor format version with an identity-like step. Breaking changes are major and need a fixture of the old format in `tests/fixtures`.
- The original is snapshotted before a migrated project is saved (Phase 1).
- The registry has one step, 1.0.0 to 1.1.0, tested with a saved 1.0 file (`tests/fixtures/acme-1.0.json`).
