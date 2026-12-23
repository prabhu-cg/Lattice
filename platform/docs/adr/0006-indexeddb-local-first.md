# 6. IndexedDB, local first
Status: accepted (adapter in Phase 1)

**Decision.** Persist in IndexedDB behind `ProjectRepository`; files are the portable form.
**Consequences.** No account needed. Data is per browser and can be evicted, so export must stay prominent.
