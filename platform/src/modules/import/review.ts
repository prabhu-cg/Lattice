/** Compares a draft with a project, then applies the person's choices. Nothing is written until commit. */
import { fail, ok, type Result } from '../../shared/result.ts';
import { collectionId, emptyCollection } from '../foundations/index.ts';
import type { Bundle, Component, Token, TokenCollection, TokenType, TokenValue } from '../specification/index.ts';
import { collectIds, uniqueId, uniqueName } from '../studio/index.ts';
import { isAlias } from '../tokens/index.ts';
import { validateProject } from '../validation/index.ts';
import { NO_A11Y, NO_DESCRIPTION, type Diagnostic, type Draft, type DraftComponent, type DraftToken } from './draft.ts';

export type Status = 'new' | 'identical' | 'conflict';
/** add: create it. replace: overwrite the matching entity, keeping its id. use: keep the existing one and point references at it. */
export type Action = 'add' | 'replace' | 'use' | 'skip';

export interface Decision {
  action: Action;
  /** A new name (dot path for tokens). */
  name?: string;
  category?: Component['category'];
  /** For "use": the existing entity to point at. */
  target?: string;
}
export type Decisions = Record<string, Decision>;

export interface ReviewItem {
  key: string;
  name: string;
  status: Status;
  /** The existing entity with the same name or id. */
  match?: string;
  suggested: Decision;
}

export interface Analysis {
  tokens: ReviewItem[];
  components: ReviewItem[];
  findings: {
    missing: string[];
    duplicates: string[];
    unresolved: string[];
    naming: string[];
    unsupported: string[];
    accessibility: string[];
  };
  diagnostics: Diagnostic[];
}

const kebab = (segment: string) => segment.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'token';
export const normalisePath = (path: string[]) => path.map(kebab);

/** Values by mode name, with aliases written as the path they point to, so two projects can be compared. */
function shape(type: TokenType, values: Record<string, TokenValue>, pathOf: (ref: string) => string | undefined) {
  return JSON.stringify([type, Object.keys(values).sort().map((mode) => {
    const value = values[mode]!;
    return [mode, isAlias(value) ? { ref: pathOf(value.ref) ?? value.ref } : value];
  })]);
}

const existingTokens = (bundle: Bundle) => bundle.tokenCollections.flatMap((collection) => collection.tokens.map((token) => ({ token, collection })));
const namedValues = (token: Token, collection: TokenCollection) => Object.fromEntries(Object.entries(token.values).map(([id, v]) => [collection.modes.find((m) => m.id === id)?.name ?? id, v]));

/** Component content without the things that differ between two copies of the same component. */
const essence = (c: Component) => JSON.stringify({ ...c, metadata: undefined });

export function analyse(draft: Draft, bundle: Bundle): Analysis {
  const findings: Analysis['findings'] = { missing: [], duplicates: [], unresolved: [], naming: [], unsupported: [], accessibility: [] };
  const existing = existingTokens(bundle);
  const existingPath = new Map(existing.map((e) => [e.token.id as string, e.token.path.join('.')]));
  const draftByKey = new Map(draft.tokens.map((t) => [t.key, t]));
  const draftPath = (key: string) => {
    const found = draftByKey.get(key);
    return found ? normalisePath(found.path).join('.') : existingPath.get(key);
  };

  const seenPaths = new Map<string, string>();
  const seenValues = new Map<string, string>();
  const tokens = draft.tokens.map((token): ReviewItem => {
    const name = normalisePath(token.path).join('.');
    if (name !== token.path.join('.')) findings.naming.push(`Token "${token.path.join('.')}" becomes "${name}".`);
    if (seenPaths.has(name)) findings.duplicates.push(`"${token.path.join('.')}" and "${seenPaths.get(name)}" would both be called ${name}.`);
    seenPaths.set(name, token.path.join('.'));
    const signature = shape(token.type, token.values, draftPath);
    const twin = seenValues.get(signature);
    if (twin && !Object.values(token.values).some(isAlias)) findings.duplicates.push(`"${name}" has the same value as "${twin}".`);
    seenValues.set(signature, name);
    for (const value of Object.values(token.values)) if (isAlias(value) && !draftPath(value.ref)) findings.unresolved.push(`"${name}" refers to "${value.ref}", which is not in the source or the project.`);

    const match = existing.find((e) => e.token.path.join('.') === name) ?? existing.find((e) => e.token.id === token.key);
    if (!match) return { key: token.key, name, status: 'new', suggested: { action: 'add' } };
    const same = shape(match.token.type, namedValues(match.token, match.collection), (ref) => existingPath.get(ref)) === signature;
    return { key: token.key, name, status: same ? 'identical' : 'conflict', match: match.token.id, suggested: same ? { action: 'use', target: match.token.id } : { action: 'skip' } };
  });

  const seenComponents = new Set<string>();
  const draftIds = new Set(draft.components.map((c) => c.key));
  const components = draft.components.map(({ key, component, missing, unsupported }): ReviewItem => {
    const name = component.name;
    if (seenComponents.has(name)) findings.duplicates.push(`Two components in the source are called ${name}.`);
    seenComponents.add(name);
    if (missing.length) findings.missing.push(`${name}: no ${missing.join(', ')}.`);
    if (component.description === NO_DESCRIPTION && !missing.includes('description')) findings.missing.push(`${name}: no description.`);
    for (const item of unsupported) findings.unsupported.push(`${name}: ${item}`);
    const a11y = component.accessibility;
    if (a11y.nameSource === NO_A11Y) findings.accessibility.push(`${name}: the source says nothing about its role, accessible name or keyboard use.`);
    else {
      if (/input|select|button/i.test(name) && !a11y.keyboard.length) findings.accessibility.push(`${name}: no keyboard behaviour is described.`);
      if (!a11y.contrastPairs.length) findings.accessibility.push(`${name}: no contrast pairs are declared, so contrast is not checked.`);
    }
    for (const dependency of component.dependencies) {
      if (!draftIds.has(dependency.componentId) && !bundle.components.some((c) => c.id === dependency.componentId)) findings.unresolved.push(`${name} depends on "${dependency.componentId}", which is not in the source or the project.`);
    }
    const referenced = new Set([...JSON.stringify(component).matchAll(/"(tok_[a-z0-9-]+)"/g)].map((m) => m[1]!));
    for (const ref of referenced) if (!draftByKey.has(ref) && !existingPath.has(ref)) findings.unresolved.push(`${name} uses the token "${ref}", which is not in the source or the project.`);

    const match = bundle.components.find((c) => c.id === component.id) ?? bundle.components.find((c) => c.name === name);
    if (!match) return { key, name, status: 'new', suggested: { action: 'add', category: component.category } };
    const same = essence(match) === essence(component);
    return { key, name, status: same ? 'identical' : 'conflict', match: match.id, suggested: { action: same ? 'use' : 'skip', target: match.id, category: component.category } };
  });

  return { tokens, components, findings, diagnostics: draft.diagnostics };
}

export interface Committed {
  bundle: Bundle;
  added: { tokens: number; components: number };
  replaced: { tokens: number; components: number };
  notes: string[];
}

const categoryOf = (token: DraftToken): TokenCollection['category'] => {
  const name = token.path.join('.').toLowerCase();
  if (token.type === 'color') return 'color';
  if (token.type === 'shadow') return 'elevation';
  if (token.type === 'border') return 'border';
  if (token.type === 'duration' || token.type === 'cubicBezier') return 'motion';
  if (token.type === 'fontFamily' || token.type === 'fontWeight' || token.type === 'typography' || /font|line|letter|text/.test(name)) return 'typography';
  if (/radius|corner|round/.test(name)) return 'radius';
  if (/border|stroke|outline/.test(name)) return 'border';
  if (/breakpoint|screen/.test(name)) return 'breakpoint';
  return token.type === 'dimension' ? 'spacing' : 'mixed';
};

export function commit(draft: Draft, bundle: Bundle, decisions: Decisions): Result<Committed> {
  const analysis = analyse(draft, bundle);
  const decide = (item: ReviewItem) => decisions[item.key] ?? item.suggested;
  const next = structuredClone(bundle);
  const system = next.designSystems[0];
  if (!system) return fail('validation.failed', 'The project has no design system to import into.');
  const notes: string[] = [];
  const added = { tokens: 0, components: 0 };
  const replaced = { tokens: 0, components: 0 };

  const taken = collectIds(next);
  const tokenIds = new Map<string, string>();
  const plan: { draft: DraftToken; decision: Decision; id: string }[] = [];
  draft.tokens.forEach((token, i) => {
    const item = analysis.tokens[i]!;
    const decision = decide(item);
    if (decision.action === 'skip') {
      if (item.match) tokenIds.set(token.key, item.match);
      return;
    }
    if (decision.action === 'use') return void tokenIds.set(token.key, decision.target ?? item.match ?? token.key);
    let id = decision.action === 'replace' && item.match ? item.match : '';
    if (!id) {
      // Keep the source id when it is a valid, free one.
      id = /^tok_[a-z0-9-]+$/.test(token.key) && !taken.has(token.key) ? token.key : uniqueId('tok', normalisePath(token.path).join('-'), taken);
      taken.add(id);
    }
    tokenIds.set(token.key, id);
    plan.push({ draft: token, decision, id });
  });

  const known = () => new Set(next.tokenCollections.flatMap((c) => c.tokens.map((t) => t.id as string)));
  const planned = new Set(plan.map((p) => p.id));
  const resolvable = (ref: string) => planned.has(tokenIds.get(ref) ?? ref) || known().has(tokenIds.get(ref) ?? ref);

  for (const { draft: token, decision, id } of plan) {
    const path = (decision.name ? decision.name.split('.') : token.path).map(kebab) as Token['path'];
    const current = next.tokenCollections.find((c) => c.tokens.some((t) => t.id === id));
    const category = current?.category ?? categoryOf(token);
    let collection = current ?? next.tokenCollections.find((c) => c.category === category);
    if (!collection) {
      collection = emptyCollection(category);
      if (taken.has(collection.id)) collection.id = uniqueId('col', collectionId(category).slice(4), taken);
      taken.add(collection.id);
      next.tokenCollections.push(collection);
      system.tokenCollectionIds.push(collection.id);
    }
    const values: Token['values'] = {};
    for (const [modeName, value] of Object.entries(token.values)) {
      if (isAlias(value) && !resolvable(value.ref)) {
        notes.push(`${path.join('.')}: the ${modeName} alias to "${value.ref}" could not be resolved and was left out.`);
        continue;
      }
      let mode = collection.modes.find((m) => m.name.toLowerCase() === modeName.toLowerCase());
      if (!mode && modeName === 'default') mode = collection.modes.find((m) => m.id === collection!.defaultModeId);
      // A light value belongs to a single-theme collection's default.
      if (!mode && modeName === 'light') mode = collection.modes.find((m) => m.id === collection!.defaultModeId);
      if (!mode) {
        mode = { id: uniqueId('mod', `${collection.category}-${modeName}`, taken), name: modeName };
        taken.add(mode.id);
        collection.modes.push(mode);
      }
      values[mode.id] = isAlias(value) ? { ref: tokenIds.get(value.ref) ?? value.ref } : value;
    }
    const first = Object.values(values)[0];
    if (first === undefined) {
      notes.push(`${path.join('.')} has no usable value and was not imported.`);
      planned.delete(id);
      continue;
    }
    values[collection.defaultModeId] ??= first;
    const imported: Token = {
      id, path, type: token.type, values,
      since: collection.version,
      ...(token.tier && { tier: token.tier }),
      ...(token.description && { description: token.description }),
      ...(token.deprecated && { deprecated: { since: collection.version, reason: token.deprecated } }),
    };
    const at = collection.tokens.findIndex((t) => t.id === id);
    if (at >= 0) {
      collection.tokens[at] = { ...collection.tokens[at]!, ...imported, since: collection.tokens[at]!.since };
      replaced.tokens++;
    } else {
      collection.tokens.push(imported);
      added.tokens++;
    }
  }

  const componentIds = new Map<string, string>();
  const names = next.components.map((c) => c.name);
  const chosen: { source: DraftComponent; decision: Decision; component: Component; match?: string }[] = [];
  draft.components.forEach((source, i) => {
    const item = analysis.components[i]!;
    const decision = decide(item);
    if (decision.action === 'skip' || decision.action === 'use') {
      const target = decision.target ?? item.match;
      if (target) componentIds.set(source.key, target);
      return;
    }
    const component = structuredClone(source.component);
    component.category = decision.category ?? component.category;
    if (decision.action === 'replace' && item.match) {
      component.id = item.match;
      component.name = next.components.find((c) => c.id === item.match)!.name;
    } else {
      component.name = uniqueName(decision.name?.replace(/[^A-Za-z0-9]/g, '') || component.name, names);
      names.push(component.name);
      if (taken.has(component.id)) component.id = uniqueId('cmp', component.name, taken);
    }
    componentIds.set(source.key, component.id);
    chosen.push({ source, decision, component, ...(decision.action === 'replace' && item.match && { match: item.match }) });
  });

  for (const { component: draftedComponent, match } of chosen) {
    // Ids inside the component must be unique across the project; rename any that clash.
    const others = collectIds({ ...next, components: next.components.filter((c) => c.id !== match) });
    const renames = new Map<string, string>();
    for (const id of collectIds(draftedComponent)) {
      if (id === draftedComponent.id || !others.has(id)) continue;
      const [prefix, ...rest] = id.split('_');
      const fresh = uniqueId(prefix!, rest.join('_'), new Set([...others, ...renames.values()]));
      renames.set(id, fresh);
    }
    const component = JSON.parse(JSON.stringify(draftedComponent), (_, value) => (typeof value === 'string' ? (renames.get(value) ?? tokenIds.get(value) ?? componentIds.get(value) ?? value) : value)) as Component;

    // Drop references to things that were not brought in, and say so.
    const present = known();
    const willExist = new Set([...next.components.map((c) => c.id as string), ...componentIds.values()].filter((id) => next.components.some((c) => c.id === id) || chosen.some((c) => componentIds.get(c.source.key) === id)));
    const keep = <T extends { tokenId: string }>(list: T[]) => list.filter((b) => present.has(b.tokenId) || (notes.push(`${component.name}: a reference to the token "${b.tokenId}" was removed.`), false));
    component.styles = keep(component.styles);
    component.responsive = component.responsive.map((r) => ({ ...r, styles: keep(r.styles) }));
    component.states = component.states.map((s) => ({ ...s, styles: keep(s.styles) }));
    component.variants = component.variants.map((v) => ({ ...v, options: v.options.map((o) => ({ ...o, styles: keep(o.styles) })) as typeof v.options }));
    component.accessibility.contrastPairs = component.accessibility.contrastPairs.filter((p) => present.has(p.foregroundTokenId) && present.has(p.backgroundTokenId));
    component.dependencies = component.dependencies.filter((d) => willExist.has(d.componentId) || (notes.push(`${component.name}: the dependency on "${d.componentId}" was removed.`), false));
    component.slots = component.slots.map((s) => {
      const allowed = s.allowedComponentIds?.filter((id) => willExist.has(id));
      const { allowedComponentIds: _, ...rest } = s;
      return allowed?.length ? { ...rest, allowedComponentIds: allowed } : rest;
    });

    if (match) {
      next.components[next.components.findIndex((c) => c.id === match)] = component;
      replaced.components++;
    } else {
      next.components.push(component);
      system.componentIds.push(component.id);
      added.components++;
    }
  }

  const describe = (issue: { code: string; message: string }) => `${issue.code}: ${issue.message}`;
  const before = new Set(validateProject(bundle).issues.map(describe));
  const introduced = validateProject(next).issues.filter((i) => i.severity === 'error' && !before.has(describe(i)));
  // Problems the source brought are the person's to fix in the editors; a broken structure or reference is not committed.
  const blocking = introduced.filter((i) => /^(schema\.|id\.|reference\.|token\.(duplicate-path|path-is-group|alias|unknown-mode|no-default))/.test(i.code));
  if (blocking.length) return fail('validation.failed', `Nothing was imported. ${blocking.slice(0, 3).map((i) => i.message).join(' ')}`, blocking);
  for (const issue of introduced) notes.push(`To fix after import: ${issue.message}`);
  return ok({ bundle: next, added, replaced, notes: [...new Set(notes)] });
}
