/** Validates the sample project, or a project file given as an argument. Exits non-zero on errors. */
import { readFileSync } from 'node:fs';
import { acme } from '../samples/acme/index.ts';
import { openProject } from '../src/modules/import/index.ts';

const file = process.argv[2];
const result = openProject(file ? readFileSync(file, 'utf8') : JSON.stringify(acme));
if (!result.ok) {
  console.error(result.error.message);
  process.exit(1);
}
const { issues, valid } = result.value.report;
for (const i of issues) console.log(`${i.severity.padEnd(7)} ${i.code.padEnd(28)} ${i.path}  ${i.message}`);
console.log(`${file ?? 'samples/acme'}: ${valid ? 'valid' : 'invalid'}, ${issues.filter((i) => i.severity === 'error').length} errors, ${issues.filter((i) => i.severity === 'warning').length} warnings`);
process.exit(valid ? 0 : 1);
