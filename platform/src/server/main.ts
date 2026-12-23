/** node src/server/main.ts config.json [--port 8787] [--host 127.0.0.1] */
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { nodeServer } from './node.ts';

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => (args.includes(name) ? args[args.indexOf(name) + 1]! : fallback);
const path = args[0];
if (!path || path.startsWith('--')) {
  console.error('Usage: node src/server/main.ts <config.json> [--port 8787] [--host 127.0.0.1]');
  process.exit(1);
}
const config = readConfig(readFileSync(path, 'utf8'));
const beside = (p: string) => resolve(dirname(path), p);
config.registries = beside(config.registries);
const auditLog = config.auditLog && beside(config.auditLog);
const host = option('--host', '127.0.0.1');
const port = Number(option('--port', '8787'));

const app = createApp(config, {
  audit: (entry) => (auditLog ? appendFileSync(auditLog, `${JSON.stringify(entry)}\n`) : console.log(JSON.stringify(entry))),
  log: (message) => console.error(message),
});
nodeServer(app).listen(port, host, () => {
  console.error(`Lattice server on http://${host}:${port} with ${config.tokens.length} token(s).`);
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) console.error('Listening beyond this machine. Put HTTPS in front: tokens must not travel in clear text.');
});
