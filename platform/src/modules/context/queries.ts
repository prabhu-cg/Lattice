/** Read-only questions about a project. The MCP server and the context export both answer from these. */
import { adapters } from '../adapters/index.ts';
import { guidance } from '../documentation/index.ts';
import { propsSchema, typescriptTypes } from '../export/index.ts';
import type { Bundle, Component, TokenCollection } from '../specification/index.ts';
import { createTokenIndex, formatValue, isAlias, resolveToken, tokenPath } from '../tokens/index.ts';

export const findComponent = (bundle: Bundle, idOrName: string): Component | undefined =>
  bundle.components.find((c) => c.id === idOrName) ?? bundle.components.find((c) => c.name.toLowerCase() === idOrName.trim().toLowerCase());

export const listSystems = (bundle: Bundle) =>
  bundle.designSystems.map((s) => ({ id: s.id, name: s.name, version: s.version, status: s.status, description: s.description, cssPrefix: s.cssPrefix, project: bundle.workspace.name, components: s.componentIds.length, tokens: bundle.tokenCollections.filter((c) => s.tokenCollectionIds.includes(c.id)).reduce((n, c) => n + c.tokens.length, 0) }));

export function tokenList(bundle: Bundle, filter: { category?: TokenCollection['category']; mode?: string; query?: string } = {}) {
  const index = createTokenIndex(bundle.tokenCollections);
  const query = filter.query?.toLowerCase();
  return bundle.tokenCollections
    .filter((c) => !filter.category || c.category === filter.category)
    .flatMap((collection) =>
      collection.tokens
        .filter((t) => !query || tokenPath(t).toLowerCase().includes(query))
        .map((token) => {
          const modes = collection.modes.filter((m) => !filter.mode || m.name === filter.mode || collection.modes.length === 1);
          return {
            id: token.id,
            path: tokenPath(token),
            type: token.type,
            category: collection.category,
            ...(token.tier && { tier: token.tier }),
            ...(token.description && { description: token.description }),
            ...(token.deprecated && { deprecated: token.deprecated.reason }),
            values: Object.fromEntries(modes.map((mode) => {
              const raw = token.values[mode.id] ?? token.values[collection.defaultModeId]!;
              const resolved = resolveToken(index, token.id, mode.name);
              return [mode.name, {
                value: resolved.ok ? resolved.value.value : null,
                text: resolved.ok ? formatValue(resolved.value.value) : 'unresolved',
                ...(isAlias(raw) && { aliasOf: tokenPath(index.get(raw.ref)!.token) }),
              }];
            })),
          };
        }),
    );
}

export const summary = (component: Component) => ({ id: component.id, name: component.name, category: component.category, status: component.status, version: component.version, description: component.description });

/** Matches every word against the name, description, category, tags and property names. */
export function searchComponents(bundle: Bundle, query = '', category?: Component['category']) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return bundle.components
    .filter((c) => !category || c.category === category)
    .filter((c) => {
      const text = [c.name, c.description, c.category, c.documentation.summary, ...c.metadata.tags, ...c.properties.map((p) => p.name)].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .map(summary);
}

export const componentSchema = (component: Component) => ({ properties: propsSchema(component), typescript: typescriptTypes(component), slots: component.slots, events: component.events, states: component.states.map((s) => s.name) });

export const usageGuidelines = (bundle: Bundle, component: Component) => ({
  component: component.name,
  authored: {
    summary: component.documentation.summary,
    whenToUse: component.documentation.whenToUse,
    whenNotToUse: component.documentation.whenNotToUse,
    do: component.documentation.do,
    dont: component.documentation.dont,
    antiPatterns: component.documentation.antiPatterns,
    ...(component.documentation.supplementary && { notes: component.documentation.supplementary }),
  },
  derivedFromSpecification: guidance(bundle, component),
  accessibility: component.accessibility,
});

export function componentExamples(bundle: Bundle, component: Component) {
  const code = adapters.flatMap((adapter) => {
    const result = adapter.generate(bundle, component.id);
    const example = result.ok ? result.value.find((f) => f.name.includes('.example.')) : undefined;
    return [{ framework: adapter.framework, ...(example ? { file: example.name, code: example.contents } : { unavailable: result.ok ? 'No example.' : result.error.message }) }];
  });
  return { component: component.name, examples: component.documentation.examples, code, note: 'The code is generated from the specification. It is not the published implementation of a component library.' };
}

export function dependencies(bundle: Bundle, component: Component) {
  const tokens = new Map(bundle.tokenCollections.flatMap((c) => c.tokens.map((t) => [t.id as string, tokenPath(t)] as const)));
  const used = [...new Set([...JSON.stringify(component).matchAll(/"(tok_[a-z0-9-]+)"/g)].map((m) => m[1]!))];
  return {
    component: component.name,
    dependsOn: component.dependencies.map((d) => ({ id: d.componentId, name: bundle.components.find((c) => c.id === d.componentId)?.name ?? null, range: d.range, kind: d.kind })),
    usedBy: bundle.components.filter((c) => c.dependencies.some((d) => d.componentId === component.id) || c.slots.some((s) => s.allowedComponentIds?.includes(component.id))).map((c) => ({ id: c.id, name: c.name })),
    tokens: used.map((id) => ({ id, path: tokens.get(id) ?? null })),
  };
}

export const systemContext = (bundle: Bundle) => ({
  systems: listSystems(bundle),
  themes: [...new Set(bundle.tokenCollections.flatMap((c) => c.modes.map((m) => m.name)))],
  tokenCategories: bundle.tokenCollections.map((c) => ({ category: c.category, tokens: c.tokens.length })),
  components: bundle.components.map(summary),
  rules: agentRules,
});

export const agentRules = [
  'Use only the components, properties and values the specification lists. If something is missing, say so instead of inventing it.',
  'Style with tokens. Prefer semantic tokens over global ones, and never copy a literal value where a token exists.',
  'Keep every required property, slot and accessible name.',
  'Follow the keyboard behaviour and role of each component.',
  'A "draft" component may still change; say so when you use one.',
];
