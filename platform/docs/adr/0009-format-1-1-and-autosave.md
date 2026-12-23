# 9. Format 1.1 and whole-bundle autosave

**Status:** accepted

## Context

Authoring needs token tiers, a way to say how a part is drawn, and hand-written notes. Phase 0 proposed IndexedDB storage with one record per document.

## Decision

- Format 1.1.0 adds optional fields only (`Token.tier`, `AnatomyPart.element`, `layout`, `itemsPropertyId`, `documentation.supplementary`, `DesignSystem.cssPrefix`, `Workspace.description`) and two categories. A 1.0 migration infers tiers; the original is kept in a backup store.
- Each project is one record holding the whole bundle, saved in one transaction that compares revisions.
- An edit that would make the bundle structurally invalid is refused. Semantic errors are kept as drafts and block export.

## Consequences

Saves are atomic and simple, and undo is a list of bundles. A very large system rewrites the whole record on each save; split records if a save exceeds about 100 ms.
