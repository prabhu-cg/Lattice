# 13. The cloud holds revisions; editing stays local

**Decision.** A cloud project is edited as a local project and synced by three-way merge with optimistic concurrency. Permissions are enforced only in the database, in SQL functions.

**Why.** One editor for both cases, offline work, no live server to run, and rules that hold whatever the client does.

**Cost.** No live presence or character-level merging; two edits to one value need a person.
