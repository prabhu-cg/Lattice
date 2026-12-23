/** node scripts/usage.ts <project.lattice.json> <source folder> [usage.json]. Reads source, sends nothing. */
import { existsSync, lstatSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { scanUsage } from '../src/modules/governance/index.ts';
import { openProject } from '../src/modules/import/index.ts';

const [projectPath, folder, out = 'usage.json'] = process.argv.slice(2);
if (!projectPath || !folder) {
  console.error('Usage: node scripts/usage.ts <project.lattice.json> <source folder> [usage.json]');
  process.exit(1);
}
const opened = openProject(readFileSync(projectPath, 'utf8'));
if (!opened.ok || !opened.value.bundle) {
  console.error('That project file could not be opened.');
  process.exit(1);
}
function* sources(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.') || name === 'dist' || name === 'build') continue;
    const path = join(dir, name);
    const info = lstatSync(path);
    if (info.isDirectory()) yield* sources(path);
    else if (info.isFile() && info.size < 1024 * 1024 && /\.(tsx|jsx|vue|svelte|astro|html)$/.test(name)) yield readFileSync(path, 'utf8');
  }
}
if (existsSync(out)) {
  console.error(`${out} already exists.`);
  process.exit(1);
}
const usage = scanUsage(sources(folder), opened.value.bundle);
writeFileSync(out, `${JSON.stringify(usage, null, 2)}\n`);
console.log(`Scanned ${usage.scanned} files. Wrote ${out}.`);
