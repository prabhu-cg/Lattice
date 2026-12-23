/** Export Engine. Every export is validated first; nothing is written from a project with errors. */
import { fail, ok, type Result } from '../../shared/result.ts';
import type { Bundle, Component } from '../specification/index.ts';
import { validateProject, type Issue } from '../validation/index.ts';
import { propsSchema, typescriptTypes } from './schema.ts';
import { css, dtcg, modeNames } from './tokens.ts';

export { propsSchema, typescriptTypes } from './schema.ts';
export { css, cssVarName, dtcg, modeNames } from './tokens.ts';

export interface ExportFile {
  name: string;
  mediaType: string;
  contents: string;
}

const json = (name: string, value: unknown): ExportFile => ({ name, mediaType: 'application/json', contents: `${JSON.stringify(value, null, 2)}\n` });
export const fileStem = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lattice';

/** Errors that would make an export of this scope invalid. A component scope ignores other components. */
export function blockingIssues(bundle: Bundle, componentId?: string): Issue[] {
  const others = bundle.components.flatMap((c, i) => (componentId && c.id !== componentId ? [`/components/${i}/`] : []));
  return validateProject(bundle).issues.filter((i) => i.severity === 'error' && !others.some((prefix) => `${i.path}/`.startsWith(prefix)));
}

function guard<T>(bundle: Bundle, componentId: string | undefined, make: () => Result<T>): Result<T> {
  const issues = blockingIssues(bundle, componentId);
  return issues.length ? fail('validation.failed', `Fix ${issues.length} ${issues.length === 1 ? 'error' : 'errors'} before exporting. First: ${issues[0]!.message}`, issues) : make();
}

export type ProjectFormat = 'project' | 'dtcg' | 'css' | 'docs' | 'schemas' | 'types';
export type ComponentFormat = 'json' | 'schema' | 'types' | 'markdown';

export interface Docs {
  (bundle: Bundle, component: Component): string;
}

export function exportComponent(bundle: Bundle, componentId: string, format: ComponentFormat, docs: Docs): Result<ExportFile> {
  const component = bundle.components.find((c) => c.id === componentId);
  if (!component) return fail('validation.failed', 'That component is not in the project.');
  const stem = fileStem(component.name);
  return guard(bundle, componentId, () => {
    if (format === 'json') return ok(json(`${stem}.component.json`, component));
    if (format === 'schema') return ok(json(`${stem}.props.schema.json`, propsSchema(component)));
    if (format === 'types') return ok({ name: `${component.name}.types.ts`, mediaType: 'text/plain', contents: typescriptTypes(component) });
    return ok({ name: `${stem}.md`, mediaType: 'text/markdown', contents: docs(bundle, component) });
  });
}

export function exportProject(bundle: Bundle, format: ProjectFormat, docs: Docs): Result<ExportFile[]> {
  return guard(bundle, undefined, (): Result<ExportFile[]> => {
    const stem = fileStem(bundle.workspace.name);
    switch (format) {
      case 'project':
        return ok([json(`${stem}.lattice.json`, bundle)]);
      case 'dtcg':
        return ok(modeNames(bundle).filter((m, _, all) => m !== 'default' || all.length === 1).map((mode) => json(`${stem}.${fileStem(mode)}.tokens.json`, dtcg(bundle, mode))));
      case 'css': {
        const result = css(bundle);
        return result.ok ? ok([{ name: `${stem}.css`, mediaType: 'text/css', contents: result.value }]) : result;
      }
      case 'docs':
        return ok(bundle.components.map((c) => ({ name: `${fileStem(c.name)}.md`, mediaType: 'text/markdown', contents: docs(bundle, c) })));
      case 'schemas':
        return ok(bundle.components.map((c) => json(`${fileStem(c.name)}.props.schema.json`, propsSchema(c))));
      case 'types':
        return ok(bundle.components.map((c) => ({ name: `${c.name}.types.ts`, mediaType: 'text/plain', contents: typescriptTypes(c) })));
    }
  });
}
