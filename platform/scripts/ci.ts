/**
 * For pipelines: node scripts/ci.ts <project.lattice.json> [--registry file] [--strict] [--require-docs]
 * Exit 1 on validation errors; --strict also on warnings and deprecated usage;
 * --require-docs on missing documentation; with --registry, on a breaking change
 * whose design system version was not given a new major number.
 */
import { readFileSync } from 'node:fs';
import semver from 'semver';
import { healthReport } from '../src/modules/governance/index.ts';
import { openProject } from '../src/modules/import/index.ts';
import { openRegistry } from '../src/modules/registry/index.ts';

const args = process.argv.slice(2);
const registryPath = args.includes('--registry') ? args[args.indexOf('--registry') + 1] : undefined;
const projectPath = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--registry');
const stop = (message: string): never => {
  console.error(message);
  process.exit(2);
};
const opened = openProject(readFileSync(projectPath ?? stop('Name the project file.'), 'utf8'));
if (!opened.ok) stop(opened.error.message);
const { bundle, report } = (opened as Extract<typeof opened, { ok: true }>).value;
if (!bundle) {
  for (const i of report.issues) console.error(`error ${i.path}: ${i.message}`);
  process.exit(1);
}
const registry = registryPath ? await openRegistry(readFileSync(registryPath, 'utf8')) : undefined;
if (registry && !registry.ok) stop(registry.error.message);
const health = healthReport(bundle, registry?.ok ? { registry: registry.value } : {});
const { automated, drift } = health;

const failures: string[] = [];
if (automated.errors) failures.push(`${automated.errors} validation errors`);
if (args.includes('--strict') && automated.warnings) failures.push(`${automated.warnings} warnings`);
if (args.includes('--strict') && automated.deprecated.length) failures.push(`${automated.deprecated.length} uses of deprecated items`);
if (args.includes('--require-docs') && automated.missingDocumentation.length) failures.push(`${automated.missingDocumentation.length} components with incomplete documentation`);
const version = bundle.designSystems[0]?.version;
if (drift?.changes.some((c) => c.level === 'major') && version && semver.major(version) <= semver.major(drift.release)) failures.push(`breaking changes since ${drift.release} but the version is still ${version}`);

console.log(JSON.stringify({ errors: automated.errors, warnings: automated.warnings, missingDocumentation: automated.missingDocumentation.length, deprecated: automated.deprecated.length, tokens: automated.tokens.length, ...(drift && { changesSinceRelease: drift.changes.length, release: drift.release }) }, null, 2));
if (failures.length) {
  console.error(`Failed: ${failures.join('; ')}.`);
  process.exit(1);
}
