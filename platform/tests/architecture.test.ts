/** Enforces the module boundaries written in docs/architecture.md, and keeps generated types current. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generate, output } from '../scripts/generate-types.ts';
import { schemas } from '../src/modules/specification/index.ts';
import { propertyTokenTypes } from '../src/modules/validation/index.ts';

const allowed: Record<string, string[]> = {
  specification: [],
  tokens: ['specification'],
  validation: ['specification', 'tokens'],
  workspace: ['specification', 'foundations'],
  foundations: ['specification', 'tokens'],
  studio: ['specification', 'foundations'],
  preview: ['specification', 'tokens'],
  export: ['specification', 'tokens', 'validation'],
  import: ['specification', 'validation', 'tokens', 'studio', 'foundations'],
  documentation: ['specification', 'tokens'],
  adapters: ['specification', 'export', 'tokens'],
  context: ['specification', 'tokens', 'export', 'validation', 'documentation', 'adapters'],
  registry: ['specification', 'validation'],
  publishing: ['specification', 'tokens', 'export', 'documentation', 'registry'],
  packages: ['specification', 'export', 'documentation', 'context', 'adapters', 'registry', 'publishing'],
  github: ['export', 'registry'],
  collaboration: ['specification'],
  cloud: ['specification', 'validation', 'import', 'workspace', 'collaboration'],
  ai: ['specification', 'tokens', 'validation', 'studio', 'import', 'registry'],
  governance: ['specification', 'tokens', 'validation', 'registry'],
};

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const imports = (file: string) => [...readFileSync(file, 'utf8').matchAll(/from '(\.[^']+)'/g)].map((m) => relative('.', resolve(dirname(file), m[1]!)));

describe('module boundaries', () => {
  it('declares every module', () => {
    expect(readdirSync('src/modules').sort()).toEqual(Object.keys(allowed).sort());
  });
  it.each(walk('src/modules'))('%s imports only what its module may', (file) => {
    const own = file.split('/')[2]!;
    for (const target of imports(file)) {
      expect(target.startsWith('src/app'), `${file} must not import the app`).toBe(false);
      const [, kind, name, ...rest] = target.split('/');
      if (kind !== 'modules' || name === own) continue;
      expect(allowed[own], `${own} → ${name}`).toContain(name);
      expect(rest.join('/'), `${file} must use the public index of ${name}`).toBe('index.ts');
    }
  });
});

describe('schemas and types', () => {
  it('has generated types that match the schemas', async () => {
    expect(await generate()).toBe(readFileSync(output, 'utf8'));
  });
  it('maps every bindable style property to a token type', () => {
    expect(Object.keys(propertyTokenTypes).sort()).toEqual([...schemas.component.$defs.TokenBinding.properties.property.enum].sort());
  });
});
