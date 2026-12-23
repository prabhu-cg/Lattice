# 0012: Hosting is an optional self-run service

**Decision.** Hosted MCP, private documentation and package downloads are one small Node server over registry files, with hashed bearer tokens scoped to workspaces. It is not deployed with the website.

**Why.** Lattice must work without a backend or paid service, and private design systems should not sit on the project's public hosting. Files on disk keep the server free of a database and write paths.

**Cost.** Whoever wants hosting runs it, with TLS and backups. No accounts or SSO; those belong to the collaboration phase.
