# Lattice server: hosted MCP, documentation and packages (optional)

A read-only service you run yourself over your registry files. Nothing in Lattice needs it, and it is not part of the Vercel deployment. The local [stdio server](mcp.md) is unchanged.

## Set up

Needs Node 22.18 or newer. From `platform/`, after `npm ci`:

```sh
mkdir -p /srv/lattice/registries          # put *.registry.json here
node src/server/token.ts                  # prints a token and its hash
```

`/srv/lattice/lattice-server.json`:

```json
{
  "registries": "registries",
  "auditLog": "audit.log",
  "requestsPerMinute": 120,
  "publicDocs": false,
  "allowedOrigins": [],
  "tokens": [
    {
      "id": "design-team",
      "hash": "sha256:…",
      "workspaces": ["wsp_…"],
      "registries": ["reg_…"],
      "scopes": ["mcp", "docs", "packages"],
      "expiresAt": "2027-06-30T00:00:00Z"
    }
  ]
}
```

```sh
npm run serve -- /srv/lattice/lattice-server.json --port 8787
```

Paths are relative to the configuration file. Registry files are re-read when they change. Configuration changes, including revoking a token, need a restart.

## Endpoints

| Path | Scope |
|---|---|
| `POST /mcp` | `mcp` (Streamable HTTP, `Authorization: Bearer`) |
| `GET /docs/<registry>/…` | `docs` (Bearer, or Basic with the token as password for browsers) |
| `GET /packages/<registry>/<version or latest>/<type>.zip` | `packages` |
| `GET /health` | none |

Client configuration varies; the common form is:

```json
{ "mcpServers": { "lattice": { "type": "http", "url": "https://lattice.example.com/mcp", "headers": { "Authorization": "Bearer ${LATTICE_TOKEN}" } } } }
```

Tools are those of the [local server](mcp.md), with `version` to pin a release, plus `list_versions`, `compare_versions` and `resolve_reference`. Pin a version for repeatable results: without it you get the latest.

## Security model

- **Closed by default.** No tokens means nothing is served. There is no wildcard workspace.
- **Isolation.** A request sees only the registries its token names. Others answer exactly as if they did not exist.
- **Read-only.** No route or tool changes anything.
- **Tokens** are 256-bit random values; only their SHA-256 is configured. Use `expiresAt`.
- **Rate limits** per token, per anonymous address for public docs, and 10 failed sign-ins per minute per address. Counts are in memory and reset on restart.
- **Audit log:** one JSON line per request with time, address, token id, path, status, registry, MCP method, tool and pinned version. No tokens, arguments beyond those, or content. Rotate it with your usual tool.
- **Browsers:** requests from other origins are refused unless listed in `allowedOrigins`.
- **Releases** that fail their hash or validation are not served; the reason is logged on the server.

## Deployment

It speaks plain HTTP and listens on `127.0.0.1`. **Put a reverse proxy with TLS in front.** For example, with Caddy:

```text
lattice.example.com {
  reverse_proxy 127.0.0.1:8787
}
```

Behind a proxy every client appears as the proxy's address, so the sign-in limit is shared (valid tokens are unaffected). Add per-address limiting at the proxy. Run one instance, since limits are per process, as an unprivileged user that can read the registry folder and write only the log. A systemd unit:

```ini
[Service]
User=lattice
WorkingDirectory=/opt/lattice/platform
ExecStart=/usr/bin/node src/server/main.ts /srv/lattice/lattice-server.json
Restart=on-failure
ProtectSystem=strict
ReadWritePaths=/srv/lattice
```

This is token authentication for a team or a few clients. It has no user accounts, single sign-on or per-component permissions.

## Checked

Tests cover authentication, isolation between workspaces, scopes, rate limits, path handling, auditing and a real MCP client over HTTP. It has had no external security review and no load test.
