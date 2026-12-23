/** Import Engine. Opening a native Lattice file is implemented; foreign formats arrive in Phase 3. */
import { parseJson } from '../../shared/json.ts';
import { fail, ok, type Result } from '../../shared/result.ts';
import { migrate, type Bundle } from '../specification/index.ts';
import { validateProject, type ValidationReport } from '../validation/index.ts';

export interface Unmapped {
  source: string;
  reason: string;
}

export interface Importer {
  id: string;
  accepts(fileName: string): boolean;
  /** Nothing is dropped silently: what cannot be mapped is listed. */
  import(files: { name: string; contents: string }[]): Result<{ bundle: Bundle; unmapped: Unmapped[] }>;
}

export interface OpenedProject {
  /** Present only when the file is structurally a bundle, so it is safe to browse. */
  bundle?: Bundle;
  report: ValidationReport;
}

export function openProject(text: string): Result<OpenedProject> {
  const parsed = parseJson(text);
  if (!parsed.ok) return parsed;
  const migrated = migrate(parsed.value);
  if (!migrated.ok) return migrated;
  if (migrated.value.kind !== 'Bundle') return fail('validation.failed', 'This is not a Lattice project file: its "kind" must be "Bundle".');
  const report = validateProject(migrated.value);
  const structurallyValid = !report.issues.some((i) => i.code.startsWith('schema.'));
  return ok({ report, ...(structurallyValid && { bundle: migrated.value as unknown as Bundle }) });
}
