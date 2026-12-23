/** Entry point: node src/mcp/main.ts <project.lattice.json | folder> … Stdout carries the protocol only. */
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { loadProjects } from './projects.ts';
import { createServer } from './server.ts';

const paths = process.argv.slice(2);
if (!paths.length) {
  console.error('Usage: lattice-mcp <project.lattice.json | folder> …');
  process.exit(1);
}
const { projects, errors } = await loadProjects(paths);
for (const error of errors) console.error(error);
console.error(`Lattice MCP: ${projects.length} project file(s) loaded, read-only.`);
serveStdio(() => createServer(paths));
