import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import { applyBrand, brandChain, brandsOf, schemas, type Bundle } from '../specification/index.ts';
import { checkBundle } from './rules.ts';
import type { DocumentKind, Issue, ValidationReport } from './types.ts';

const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, strictTypes: false, allowUnionTypes: true });
ajv.addSchema(Object.values(schemas));

const names: Record<DocumentKind, string> = { Workspace: 'workspace', DesignSystem: 'design-system', TokenCollection: 'token-collection', Component: 'component', Bundle: 'bundle' };
const validator = (kind: DocumentKind): ValidateFunction => ajv.getSchema(`urn:lattice:schema:1.2:${names[kind]}`)!;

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

/** Each brand's references, then the system as that brand would ship it. */
function checkBrands(bundle: Bundle): Issue[] {
  const issues: Issue[] = [];
  const brands = brandsOf(bundle);
  if (!brands.length) return issues;
  const base = new Set([...checkBundle(bundle)].map((i) => `${i.code}|${i.path}|${i.message}`));
  const modes = new Map(bundle.tokenCollections.flatMap((c) => c.tokens.map((t) => [t.id as string, new Set(c.modes.map((m) => m.id as string))] as const)));
  brands.forEach((brand, at) => {
    const add = (code: string, path: string, message: string) => issues.push({ code, severity: 'error', path: `/brands/${at}${path}`, message: `${brand.name}: ${message}` });
    if (brands.findIndex((b) => b.id === brand.id) !== at) add('brand.duplicate-id', '/id', 'another brand has the same id.');
    if (brand.parentId && !brands.some((b) => b.id === brand.parentId)) add('brand.unknown-parent', '/parentId', 'the brand it inherits from does not exist.');
    else if (brandChain(bundle, brand.id)[0]?.parentId) add('brand.cycle', '/parentId', 'brands inherit from each other in a loop.');
    brand.overrides.forEach((o, i) => {
      const known = modes.get(o.tokenId);
      if (!known) return add('brand.unknown-token', `/overrides/${i}`, `overrides a token that does not exist (${o.tokenId}).`);
      for (const mode of Object.keys(o.values)) if (!known.has(mode)) add('brand.unknown-mode', `/overrides/${i}`, `${o.tokenId} has no theme ${mode}.`);
    });
    brand.variants.forEach((v, i) => {
      if (!bundle.components.some((c) => c.id === v.componentId)) add('brand.unknown-component', `/variants/${i}`, `adds a variant to a component that does not exist (${v.componentId}).`);
    });
    if (issues.some((i) => i.path.startsWith(`/brands/${at}/`))) return;
    const applied = applyBrand(bundle, brand.id);
    const structural = validateDocument(applied, 'Bundle');
    if (!structural.valid) add('brand.invalid-value', '/overrides', `a value does not suit its token. ${structural.issues[0]!.message}`);
    else for (const issue of checkBundle(applied)) if (!base.has(`${issue.code}|${issue.path}|${issue.message}`)) issues.push({ ...issue, path: `/brands/${at}${issue.path}`, message: `${brand.name}: ${issue.message}` });
  });
  return issues;
}

/** Schema check, then cross-document rules. Rules only run on structurally valid input. */
export function validateProject(input: unknown): ValidationReport {
  const structural = validateDocument(input, 'Bundle');
  if (!structural.valid) return structural;
  const bundle = input as Bundle;
  return report([...checkBundle(bundle), ...checkBrands(bundle)]);
}
