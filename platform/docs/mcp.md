# MCP server (optional, local, read-only)

Lets an MCP client, such as a coding agent, read a design system. It runs on your machine over stdio, reads only the paths you name, opens no network port and has no tool that writes.

## Setup

1. Node 22.18 or newer. In the repository root: `npm install`.
2. In the app: **Export → Complete project**, and keep the `.lattice.json` somewhere stable.
3. Register the server with absolute paths. A folder loads every `*.lattice.json` in it.

Claude Code:

```sh
claude mcp add lattice -- node /path/to/Lattice/platform/src/mcp/main.ts /path/to/system.lattice.json
```

Clients configured with JSON (Claude Desktop, Cursor and others):

```json
{
  "mcpServers": {
    "lattice": { "command": "node", "args": ["/path/to/Lattice/platform/src/mcp/main.ts", "/path/to/system.lattice.json"] }
  }
}
```

The browser keeps projects in its own storage, which the server cannot see. Export again after changes; files are re-read on every call.

For access over HTTP with authentication and version pinning, see the optional [Lattice server](hosted-mcp.md).

## Tools

| Tool | Returns |
| --- | --- |
| `list_design_systems` | Loaded systems, and files that could not be read |
| `get_design_tokens` | Values per theme and aliases; filter by category, theme, path |
| `search_components` | Matches by name, description, tags, properties |
| `get_component` | The canonical specification |
| `get_component_schema` | JSON Schema, TypeScript, slots, events, states |
| `get_usage_guidelines` | Written and derived guidance, accessibility |
| `get_component_examples` | Specified examples and generated React and Vue usage |
| `get_component_dependencies` | Dependencies, dependants, tokens |
| `get_design_system_context` | Overview and rules of use |

Built with the official [TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) (`@modelcontextprotocol/server` 2.x). Tests run it in memory and as a separate process; it has not been tried inside the clients named above.

Descriptions and notes are returned as written. Treat a project file from someone else as you would any untrusted text an agent reads.
