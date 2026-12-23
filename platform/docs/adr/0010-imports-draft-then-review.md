# 10. Imports produce a draft that a person reviews

Status: accepted

## Context
External sources disagree with the canonical model and leave facts out.

## Decision
Each adapter turns its source into a draft of canonical tokens and components plus diagnostics. One review step compares the draft with the project and applies the person's choices, then validates the result. Missing facts are marked as missing. No source format is stored.

## Consequences
A new source needs one adapter and no schema change. Source detail with no place in the model is reported and dropped.
