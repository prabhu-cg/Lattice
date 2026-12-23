/**
 * Registry files from the command line, including turning existing projects into first releases.
 *   init <out.registry.json> <project.lattice.json> [--name N] [--public]
 *   publish <reg> <project.lattice.json> [--version X] [--notes T] [--migration T]
 *   verify <reg>
 *   docs <reg> <folder>
 *   package <reg> <folder> [--type complete] [--version X]
 * Existing files are never overwritten by docs or package.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { openProject } from '../src/modules/import/index.ts';
import { buildPackage, packageTypes, type PackageType } from '../src/modules/packages/index.ts';
import { buildSite } from '../src/modules/publishing/index.ts';
import { findRelease, newRegistry, openRegistry, planRelease, publish, type Registry } from '../src/modules/registry/index.ts';
import type { ExportFile } from '../src/modules/export/index.ts';

const args = process.argv.slice(2);
const flag = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const positional = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1]?.startsWith('--') && args[i - 1] !== '--public'));
const [command, registryPath, second] = positional;
const stop = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const project = (path: string = stop('Name the project file.')) => {
  const opened = openProject(readFileSync(path, 'utf8'));
  if (!opened.ok) return stop(opened.error.message);
  return opened.value.bundle ?? stop(`Not a valid project: ${opened.value.report.issues[0]?.message}`);
};
const open = async (path: string = stop('Name the registry file.')): Promise<Registry> => {
  const result = await openRegistry(readFileSync(path, 'utf8'));
  return result.ok ? result.value : stop(result.error.message);
};
/** Written beside the target and renamed, so a failure cannot leave half a registry. */
const save = (path: string, registry: Registry) => {
  writeFileSync(`${path}.tmp`, `${JSON.stringify(registry, null, 2)}\n`);
  renameSync(`${path}.tmp`, path);
};
const write = (folder: string, files: ExportFile[]) => {
  const clash = files.find((f) => existsSync(join(folder, f.name)));
  if (clash) stop(`${join(folder, clash.name)} already exists. Choose an empty folder.`);
  for (const file of files) {
    mkdirSync(dirname(join(folder, file.name)), { recursive: true });
    writeFileSync(join(folder, file.name), file.contents, { flag: 'wx' });
  }
  console.log(`Wrote ${files.length} files to ${resolve(folder)}.`);
};

async function release(registry: Registry, projectPath: string, path: string) {
  const bundle = project(projectPath);
  const plan = planRelease(registry, bundle);
  const result = await publish(registry, bundle, { version: flag('--version') ?? plan.minimum, notes: flag('--notes') ?? '', migrationNotes: flag('--migration') ?? '' });
  if (!result.ok) return stop(result.error.message);
  save(path, result.value.registry);
  console.log(`Published ${result.value.release.version} (${result.value.release.changes.length} changes) to ${path}.`);
}

if (command === 'init') {
  if (!registryPath?.endsWith('.registry.json')) stop('The registry file name must end in .registry.json.');
  if (existsSync(registryPath!)) stop(`${registryPath} already exists.`);
  const bundle = project(second);
  const registry = newRegistry(flag('--name') ?? bundle.workspace.name, bundle.workspace.id, { visibility: args.includes('--public') ? 'public' : 'private' });
  await release(registry, second!, registryPath!);
} else if (command === 'publish') {
  await release(await open(registryPath), second!, registryPath!);
} else if (command === 'verify') {
  const registry = await open(registryPath);
  console.log(`${registry.name}: ${registry.releases.length} releases, all matching their hashes.`);
} else if (command === 'docs') {
  write(second ?? stop('Name the output folder.'), buildSite(await open(registryPath)));
} else if (command === 'package') {
  const registry = await open(registryPath);
  const type = (flag('--type') ?? 'complete') as PackageType;
  if (!packageTypes.includes(type)) stop(`Types: ${packageTypes.join(', ')}.`);
  const found = findRelease(registry, flag('--version')) ?? stop('No such release.');
  const built = await buildPackage(registry, found, type);
  if (!built.ok) stop(built.error.message);
  else write(second ?? stop('Name the output folder.'), built.value.files);
} else {
  stop('Commands: init, publish, verify, docs, package. See docs/registry.md.');
}
