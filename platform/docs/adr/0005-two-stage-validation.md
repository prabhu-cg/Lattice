# 5. Structural then semantic validation
Status: accepted

**Decision.** Schema first; cross-document rules run only on structurally valid input, as plain functions with stable codes.
**Consequences.** Rules never defend against malformed shapes. A file with structural errors shows only those until fixed.
