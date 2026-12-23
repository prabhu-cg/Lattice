/**
 * Health of a design system. Everything here is computed from the files, except
 * `humanReview`, which only reports what a person has recorded. The two are never
 * combined into one score: passing automated checks is not compliance.
 */
import { compare, latest, type Change, type Registry } from '../registry/index.ts';
import { brandsOf, canonical, fingerprint, type Bundle, type Component, type HumanReview } from '../specification/index.ts';
import { createTokenIndex, formatValue, resolveToken, tokenPath } from '../tokens/index.ts';
import { validateProject } from '../validation/index.ts';
import type { Usage } from './usage.ts';

export interface Finding {
  id: string;
  subject: string;
  message: string;
  componentId?: string;
}

export type ReviewState = 'passed' | 'failed' | 'stale' | 'none';

export interface HealthReport {
  automated: {
    errors: number;
    warnings: number;
    missingDocumentation: Finding[];
    accessibility: Finding[];
    tokens: Finding[];
    deprecated: Finding[];
    brands: { id: string; name: string; overrides: number; variants: number }[];
  };
  humanReview: { componentId: string; name: string; kind: HumanReview['kind']; state: ReviewState; reviewer?: string; at?: string }[];
  drift?: { release: string; changes: Change[] };
  adoption?: { componentId: string; name: string; files: number; instances: number; deprecated: boolean }[];
}

export const reviewKinds = ['accessibility', 'design', 'content'] as const;

/** What a review covers: the component as it was, ignoring its version and timestamps. */
export const reviewFingerprint = (component: Component) => fingerprint({ ...component, schemaVersion: undefined, version: undefined, metadata: undefined });

export function recordReview(bundle: Bundle, review: Omit<HumanReview, 'id' | 'fingerprint'>): Bundle {
  const component = bundle.components.find((c) => c.id === review.componentId);
  if (!component) return bundle;
  const reviews = bundle.reviews ?? [];
  const id = `rev_${fingerprint([review, reviews.length]).slice(0, 12)}`;
  return { ...bundle, reviews: [...reviews, { ...review, id, fingerprint: reviewFingerprint(component) }] };
}

function documentation(c: Component): Finding[] {
  const d = c.documentation;
  const missing = [!d.summary?.trim() && 'summary', !d.whenToUse.length && 'when to use', !d.whenNotToUse.length && 'when not to use', !d.do.length && 'do', !d.dont.length && "don't"].filter(Boolean);
  return missing.length ? [{ id: `doc-${c.id}`, subject: c.name, componentId: c.id, message: `Missing ${missing.join(', ')}.` }] : [];
}

function tokenFindings(bundle: Bundle): Finding[] {
  const findings: Finding[] = [];
  const index = createTokenIndex(bundle.tokenCollections);
  const referenced = new Set([...canonical([bundle.components, bundle.tokenCollections, brandsOf(bundle).map((b) => b.variants)]).matchAll(/"(?:ref|tokenId)":"(tok_[a-z0-9-]+)"/g)].map((m) => m[1]));
  const literals = new Map<string, string[]>();
  for (const collection of bundle.tokenCollections) {
    for (const token of collection.tokens) {
      const name = tokenPath(token);
      const aliases = Object.values(token.values).every((v) => v !== null && typeof v === 'object' && 'ref' in v);
      if (token.tier === 'semantic' && !aliases) findings.push({ id: `literal-${token.id}`, subject: name, message: 'A semantic token holds a literal value; point it at a global token.' });
      if (token.tier !== 'global' && !referenced.has(token.id) && collection.category === 'color') findings.push({ id: `unused-${token.id}`, subject: name, message: 'No component or token refers to it.' });
      if (token.tier === 'global' && !aliases) {
        const key = `${token.type}:${collection.modes.map((m) => { const r = resolveToken(index, token.id, m.name); return r.ok ? formatValue(r.value.value) : '?'; }).join('|')}`;
        literals.set(key, [...(literals.get(key) ?? []), name]);
      }
    }
  }
  for (const [key, names] of literals) if (names.length > 1) findings.push({ id: `same-${key}`, subject: names.join(', '), message: 'Several global tokens hold the same value.' });
  return findings;
}

function deprecations(bundle: Bundle, registry?: Registry): Finding[] {
  const findings: Finding[] = [];
  const retired = new Map(bundle.components.filter((c) => c.status === 'deprecated').map((c) => [c.id as string, c.deprecated?.reason ?? 'Deprecated.']));
  for (const notice of registry?.deprecations ?? []) retired.set(notice.componentId, notice.reason);
  const oldTokens = new Map(bundle.tokenCollections.flatMap((c) => c.tokens.filter((t) => t.deprecated).map((t) => [t.id as string, tokenPath(t)] as const)));
  for (const c of bundle.components) {
    for (const d of c.dependencies) {
      const reason = retired.get(d.componentId);
      if (reason) findings.push({ id: `dep-${c.id}-${d.componentId}`, subject: c.name, componentId: c.id, message: `Depends on ${bundle.components.find((x) => x.id === d.componentId)?.name ?? d.componentId}, which is deprecated: ${reason}` });
    }
    const used = new Set([...JSON.stringify([c.styles, c.variants, c.states, c.responsive]).matchAll(/"tokenId":"(tok_[a-z0-9-]+)"/g)].map((m) => m[1]!));
    for (const id of used) if (oldTokens.has(id)) findings.push({ id: `tok-${c.id}-${id}`, subject: c.name, componentId: c.id, message: `Uses the deprecated token ${oldTokens.get(id)}.` });
  }
  return findings;
}

export function healthReport(bundle: Bundle, options: { registry?: Registry; usage?: Usage } = {}): HealthReport {
  const { registry, usage } = options;
  const issues = validateProject(bundle).issues;
  const componentAt = (path: string) => bundle.components[Number(path.match(/^\/components\/(\d+)/)?.[1] ?? -1)];
  const accessibility = issues.filter((i) => /a11y|accessib|contrast/i.test(i.code)).map((i, n): Finding => {
    const c = componentAt(i.path);
    return { id: `a11y-${n}`, subject: c?.name ?? 'Tokens', message: i.message, ...(c && { componentId: c.id }) };
  });
  const humanReview = bundle.components.flatMap((c) =>
    reviewKinds.map((kind) => {
      const last = (bundle.reviews ?? []).filter((r) => r.componentId === c.id && r.kind === kind).at(-1);
      const state: ReviewState = !last ? 'none' : last.fingerprint !== reviewFingerprint(c) ? 'stale' : last.result;
      return { componentId: c.id as string, name: c.name, kind, state, ...(last && { reviewer: last.reviewer, at: last.at }) };
    }),
  );
  const release = registry && latest(registry);
  const retired = new Set([...bundle.components.filter((c) => c.status === 'deprecated').map((c) => c.id as string), ...(registry?.deprecations.map((d) => d.componentId) ?? [])]);
  return {
    automated: {
      errors: issues.filter((i) => i.severity === 'error').length,
      warnings: issues.filter((i) => i.severity === 'warning').length,
      missingDocumentation: bundle.components.flatMap(documentation),
      accessibility,
      tokens: tokenFindings(bundle),
      deprecated: deprecations(bundle, registry),
      brands: brandsOf(bundle).map((b) => ({ id: b.id, name: b.name, overrides: b.overrides.length, variants: b.variants.length })),
    },
    humanReview,
    ...(release && { drift: { release: release.version, changes: compare(release.bundle, bundle) } }),
    ...(usage && {
      adoption: bundle.components.map((c) => ({ componentId: c.id as string, name: c.name, ...(usage.components[c.name] ?? { files: 0, instances: 0 }), deprecated: retired.has(c.id) })).sort((a, b) => b.instances - a.instances || a.name.localeCompare(b.name)),
    }),
  };
}
