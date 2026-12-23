/** Writes the demonstration project from the starter foundations and templates. */
import { writeFileSync } from 'node:fs';
import { demoProject } from '../samples/demo.ts';

writeFileSync(new URL('../samples/demo.lattice.json', import.meta.url), `${JSON.stringify(demoProject(), null, 2)}\n`);
