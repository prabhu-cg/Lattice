/** Import Engine: native Lattice files, and adapters that draft canonical entities from other sources. */
import { parseJson, defaultLimits } from '../../shared/json.ts';
import { fail, ok, type Result } from '../../shared/result.ts';
import { migrate, type Bundle, type Component } from '../specification/index.ts';
import { validateDocument, validateProject, type ValidationReport } from '../validation/index.ts';

export interface OpenedProject {
  /** Present only when the file is structurally a bundle, so it is safe to browse. */
  bundle?: Bundle;
  report: ValidationReport;
}

/** Parses JSON or YAML under the same limits, so no route skips the safety checks. */
export async function readDocument(text: string, fileName: string): Promise<Result<unknown>> {
  if (!/\.ya?ml$/i.test(fileName)) return parseJson(text);
  if (text.length > defaultLimits.maxBytes) return fail('parse.too-large', 'The file is larger than 5 MB.');
  let json: string | undefined;
  try {
    const { parse } = await import('yaml');
    json = JSON.stringify(parse(text, { maxAliasCount: 20 }));
  } catch (error) {
    return fail('parse.invalid-yaml', `The file is not valid YAML. ${(error as Error).message.split('\n')[0]}`);
  }
  return json === undefined ? fail('parse.invalid-yaml', 'The file is empty.') : parseJson(json);
}

export function openValue(value: unknown): Result<OpenedProject> {
  const migrated = migrate(value);
  if (!migrated.ok) return migrated;
  if (migrated.value.kind !== 'Bundle') return fail('validation.failed', 'This is not a Lattice project file: its "kind" must be "Bundle".');
  const report = validateProject(migrated.value);
  const structurallyValid = !report.issues.some((i) => i.code.startsWith('schema.'));
  return ok({ report, ...(structurallyValid && { bundle: migrated.value as unknown as Bundle }) });
}

export function openProject(text: string): Result<OpenedProject> {
  const parsed = parseJson(text);
  return parsed.ok ? openValue(parsed.value) : parsed;
}

/** Reads a single component document. Whether it fits a project is checked when it is added. */
export function readComponent(value: unknown): Result<Component> {
  const migrated = migrate(value);
  if (!migrated.ok) return migrated;
  if (migrated.value.kind !== 'Component') return fail('validation.failed', 'This is not a component file: its "kind" must be "Component".');
  const report = validateDocument(migrated.value, 'Component');
  if (!report.valid) return fail('validation.failed', `The component is not valid. ${report.issues[0]!.path}: ${report.issues[0]!.message}`, report.issues);
  return ok(migrated.value as unknown as Component);
}

/** Adds a component, refusing anything that would introduce a new error or replace existing work. */
export function addComponent(bundle: Bundle, component: Component): Result<Bundle> {
  if (bundle.components.some((c) => c.id === component.id || c.name === component.name)) return fail('validation.failed', `The project already has a component with the name or id of ${component.name}.`);
  const next: Bundle = {
    ...bundle,
    components: [...bundle.components, component],
    designSystems: bundle.designSystems.map((s, i) => (i === 0 ? { ...s, componentIds: [...s.componentIds, component.id] } : s)),
  };
  const at = `/components/${bundle.components.length}`;
  const problems = validateProject(next).issues.filter((i) => i.severity === 'error' && (i.path.startsWith(at) || i.code === 'id.duplicate' || i.code === 'dependency.cycle'));
  return problems.length ? fail('validation.failed', `${component.name} does not fit this project. ${problems.slice(0, 3).map((p) => p.message).join(' ')}`, problems) : ok(next);
}

export { adapters, type Adapter } from './adapters/index.ts';
export { fetchFigma, figmaFileKey } from './adapters/figma.ts';
export { analyse, commit, normalisePath, type Action, type Analysis, type Committed, type Decision, type Decisions, type ReviewItem } from './review.ts';
export { sources, type Diagnostic, type Draft, type InputFile, type SourceId } from './draft.ts';
export { camel, draftComponent, pascal, type ComponentInput, type PropertyInput } from './draft.ts';
