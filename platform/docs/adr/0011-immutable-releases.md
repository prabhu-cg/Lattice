# 0011: Releases are immutable snapshots

**Decision.** A registry stores each release as a full copy of the design system with a content hash. Nothing edits a release; deprecation is recorded beside releases. Registries have their own file format and browser database; the canonical model is unchanged.

**Why.** Snapshots make pinned retrieval and comparison trivial and need no replay. A separate database means existing project storage needs no upgrade.

**Cost.** Files grow with each release (the demo is a few hundred kilobytes per release). Opening is capped at 40 MB. Hashes detect change, not authorship.
