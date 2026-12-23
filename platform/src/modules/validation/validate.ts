import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import { schemas, type Bundle } from '../specification/index.ts';
import { checkBundle } from './rules.ts';
import type { DocumentKind, Issue, ValidationReport } from './types.ts';

const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, strictTypes: false, allowUnionTypes: true });
ajv.addSchema(Object.values(schemas));

const names: Record<DocumentKind, string> = { Workspace: 'workspace', DesignSystem: 'design-system', TokenCollection: 'token-collection', Component: 'component', Bundle: 'bundle' };
const validator = (kind: DocumentKind): ValidateFunction => ajv.getSchema(`urn:lattice:schema:1.1:${names[kind]}`)!;

function toIssue(error: ErrorObject): Issue {
  const extra = error.params as { additionalProperty?: string; unevaluatedProperty?: string; allowedValues?: unknown[]; allowedValue?: unknown };
  const hint = extra.additionalProperty ?? extra.unevaluatedProperty ?? extra.allowedValues?.join(', ') ?? extra.allowedValue;
  return { code: `schema.${error.keyword}`, severity: 'error', path: error.instancePath || '/', message: `${error.message ?? 'is invalid'}${hint === undefined ? '' : ` (${String(hint)})`}` };
}

const order = (a: Issue, b: Issue) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1) || a.path.localeCompare(b.path, 'en') || a.code.localeCompare(b.code, 'en') || a.message.localeCompare(b.message, 'en');

function report(issues: Issue[]): ValidationReport {
  const unique = [...new Map(issues.map((i) => [`${i.code}|${i.path}|${i.message}`, i])).values()].sort(order);
  return { valid: !unique.some((i) => i.severity === 'error'), issues: unique };
}

/** Structural check of a single document against its schema. */
export function validateDocument(input: unknown, kind: DocumentKind): ValidationReport {
  const check = validator(kind);
  return report(check(input) ? [] : check.errors!.map(toIssue));
}

/** Schema check, then cross-document rules. Rules only run on structurally valid input. */
export function validateProject(input: unknown): ValidationReport {
  const structural = validateDocument(input, 'Bundle');
  return structural.valid ? report(checkBundle(input as Bundle)) : structural;
}
