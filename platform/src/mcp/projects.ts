/** Loads project files from disk. It only ever reads the paths it was started with. */
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { openProject } from '../modules/import/index.ts';
import type { Registry } from '../modules/registry/index.ts';
import type { Bundle } from '../modules/specification/index.ts';

export interface Project {
  file: string;
  bundle: Bundle;
  /** Set when the bundle is a published release. */
  registry?: Registry;
  version?: string;
}

export async function loadProjects(paths: string[]): Promise<{ projects: Project[]; errors: string[] }> {
  const projects: Project[] = [];
  const errors: string[] = [];
  for (const path of paths) {
    try {
      const files = (await stat(path)).isDirectory() ? (await readdir(path)).filter((f) => f.endsWith('.lattice.json')).sort().map((f) => join(path, f)) : [path];
      if (!files.length) errors.push(`${path}: no .lattice.json files.`);
      for (const file of files) {
        const result = openProject(await readFile(file, 'utf8'));
        if (!result.ok) errors.push(`${file}: ${result.error.message}`);
        else if (!result.value.bundle) errors.push(`${file}: not a valid project. ${result.value.report.issues[0]?.message ?? ''}`);
        else projects.push({ file, bundle: result.value.bundle });
      }
    } catch (error) {
      errors.push(`${path}: ${(error as Error).message}`);
    }
  }
  return { projects, errors };
}
