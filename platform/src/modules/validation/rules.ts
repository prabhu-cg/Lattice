import semver from 'semver';
import type { Bundle, ColorValue, Component, TokenBinding, TokenType } from '../specification/index.ts';
import { contrastRatio, createTokenIndex, resolveToken, type TokenIndex } from '../tokens/index.ts';
import type { Issue, Severity } from './types.ts';

/** Which token type each style property accepts. */
export const propertyTokenTypes: Record<TokenBinding['property'], TokenType> = {
  'background-color': 'color', color: 'color', 'border-color': 'color', 'outline-color': 'color',
  'padding-inline': 'dimension', 'padding-block': 'dimension', gap: 'dimension', 'border-radius': 'dimension', 'border-width': 'dimension', 'outline-width': 'dimension', 'outline-offset': 'dimension', 'min-height': 'dimension', 'min-width': 'dimension', width: 'dimension', 'font-size': 'dimension',
  'font-family': 'fontFamily', 'font-weight': 'fontWeight', 'line-height': 'number', typography: 'typography', 'box-shadow': 'shadow', 'transition-duration': 'duration', 'transition-timing-function': 'cubicBezier',
};

type Add = (code: string, path: string, message: string, severity?: Severity) => void;

export function checkBundle(bundle: Bundle): Issue[] {
  const issues: Issue[] = [];
  const add: Add = (code, path, message, severity = 'error') => issues.push({ code, path, message, severity });
  checkIds(bundle, add);
  checkReferences(bundle, add);
  const index = createTokenIndex(bundle.tokenCollections);
  checkTokens(bundle, index, add);
  bundle.components.forEach((component, i) => checkComponent(component, `/components/${i}`, bundle, index, add));
  checkDependencyCycles(bundle, add);
  return issues;
}

/** Ids are unique across the whole project, so any id can be referenced without a scope. */
function checkIds(bundle: Bundle, add: Add) {
  const seen = new Map<string, string>();
  const walk = (node: unknown, path: string) => {
    if (!node || typeof node !== 'object') return;
    const id = (node as { id?: unknown }).id;
    if (typeof id === 'string') {
      const first = seen.get(id);
      if (first) add('id.duplicate', `${path}/id`, `"${id}" is already used at ${first}.`);
      else seen.set(id, `${path}/id`);
    }
    for (const [key, child] of Object.entries(node)) walk(child, `${path}/${key}`);
  };
  // A brand restyles a variant by reusing its id; checkBrands validates each brand as applied.
  walk({ ...bundle, ...(bundle.brands && { brands: bundle.brands.map(({ id }) => ({ id })) }) }, '');
}

function checkReferences(bundle: Bundle, add: Add) {
  const expect = (ids: string[], known: { id: string }[], path: string, what: string) => {
    const set = new Set(known.map((k) => k.id));
    ids.forEach((id, i) => set.has(id) || add('reference.missing', `${path}/${i}`, `${what} "${id}" is not in the project.`));
  };
  expect(bundle.workspace.designSystemIds, bundle.designSystems, '/workspace/designSystemIds', 'Design system');
  bundle.designSystems.forEach((system, i) => {
    expect(system.tokenCollectionIds, bundle.tokenCollections, `/designSystems/${i}/tokenCollectionIds`, 'Token collection');
    expect(system.componentIds, bundle.components, `/designSystems/${i}/componentIds`, 'Component');
  });
}

function checkTokens(bundle: Bundle, index: TokenIndex, add: Add) {
  const paths = new Set<string>();
  bundle.tokenCollections.forEach((collection, c) => {
    const base = `/tokenCollections/${c}`;
    const modes = new Set<string>(collection.modes.map((m) => m.id));
    if (!modes.has(collection.defaultModeId)) add('token.default-mode', `${base}/defaultModeId`, 'The default mode is not one of the collection modes.');
    collection.tokens.forEach((token, t) => {
      const at = `${base}/tokens/${t}`;
      const name = token.path.join('.');
      // DTCG export addresses tokens by path, so paths must be unambiguous, including token-versus-group.
      if (paths.has(name)) add('token.duplicate-path', `${at}/path`, `The path "${name}" is used twice.`);
      paths.add(name);
      if (token.path.some((segment) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(segment))) add('token.naming', `${at}/path`, `"${name}" should use lowercase words, digits and hyphens in each part.`, 'warning');
      const targets = Object.values(token.values).flatMap((v) => (typeof v === 'object' && v !== null && 'ref' in v ? [index.get(v.ref as string)?.token] : []));
      const literal = Object.values(token.values).length > targets.length;
      if (token.tier === 'global' && targets.length) add('token.tier', `${at}/values`, `"${name}" is a global token, so it should hold a value rather than an alias.`, 'warning');
      if (token.tier === 'semantic' && literal) add('token.tier', `${at}/values`, `"${name}" is a semantic token, so it should alias another token.`, 'warning');
      if (token.tier && token.tier !== 'component' && targets.some((t) => t?.tier === 'component')) add('token.tier', `${at}/values`, `"${name}" aliases a component token. Aliases should point down a tier.`, 'warning');
      if (token.values[collection.defaultModeId] === undefined) add('token.no-default', `${at}/values`, `"${name}" has no value for the default mode.`);
      for (const modeId of Object.keys(token.values)) if (!modes.has(modeId)) add('token.unknown-mode', `${at}/values/${modeId}`, `"${modeId}" is not a mode of this collection.`);
      for (const mode of collection.modes) {
        const result = resolveToken(index, token.id, mode.name);
        if (!result.ok && result.error.reason !== 'no-value') {
          add(`token.alias-${result.error.reason}`, `${at}/values`, `"${name}" cannot be resolved: ${result.error.chain.join(' → ')}.`);
        }
      }
    });
  });
  for (const path of paths) {
    const parts = path.split('.');
    for (let i = 1; i < parts.length; i++) {
      const prefix = parts.slice(0, i).join('.');
      if (paths.has(prefix)) add('token.path-is-group', '/tokenCollections', `"${prefix}" is both a token and a group of "${path}".`);
    }
  }
}

function checkComponent(component: Component, base: string, bundle: Bundle, index: TokenIndex, add: Add) {
  const parts = new Set<string>(component.anatomy.map((p) => p.id));
  const props = new Map(component.properties.map((p) => [p.id as string, p]));
  const byName = new Map(component.properties.map((p) => [p.name as string, p]));
  const states = new Map(component.states.map((s) => [s.id as string, s]));
  const unique = (values: string[], path: string, what: string) => values.forEach((v, i) => values.indexOf(v) !== i && add('component.duplicate-name', `${base}${path}/${i}`, `${what} "${v}" is declared twice.`));
  unique(component.properties.map((p) => p.name), '/properties', 'Property');
  unique(component.states.map((s) => s.name), '/states', 'State');
  unique(component.slots.map((s) => s.name), '/slots', 'Slot');
  unique(component.events.map((e) => e.name), '/events', 'Event');

  const part = (id: string, path: string) => parts.has(id) || add('reference.part', path, `Anatomy part "${id}" does not exist.`);
  const styles = (list: TokenBinding[], path: string) => list.forEach((binding, i) => {
    const at = `${path}/${i}`;
    part(binding.partId, `${at}/partId`);
    const entry = index.get(binding.tokenId);
    if (!entry) add('reference.token', `${at}/tokenId`, `Token "${binding.tokenId}" does not exist.`);
    else if (entry.token.type !== propertyTokenTypes[binding.property]) add('token.type-mismatch', `${at}/tokenId`, `${binding.property} needs a ${propertyTokenTypes[binding.property]} token, but "${entry.token.path.join('.')}" is ${entry.token.type}.`);
  });

  component.anatomy.forEach((p, i) => p.parentId && part(p.parentId, `${base}/anatomy/${i}/parentId`));
  styles(component.styles, `${base}/styles`);
  component.responsive.forEach((rule, i) => {
    styles(rule.styles, `${base}/responsive/${i}/styles`);
    if (rule.maxWidth === undefined && rule.minWidth === undefined) add('responsive.no-condition', `${base}/responsive/${i}`, 'Give the rule a minWidth or a maxWidth.');
  });

  component.properties.forEach((prop, i) => {
    const at = `${base}/properties/${i}`;
    if (prop.required && prop.default !== undefined) add('property.required-default', `${at}/default`, `"${prop.name}" is required, so its default is never used.`, 'warning');
    if (prop.type === 'enum' && prop.default !== undefined && !prop.allowedValues.some((v) => v.value === prop.default)) add('property.default-not-allowed', `${at}/default`, `"${prop.default}" is not an allowed value of "${prop.name}".`);
    if (prop.type === 'number' && prop.default !== undefined && (prop.default < (prop.minimum ?? -Infinity) || prop.default > (prop.maximum ?? Infinity))) add('property.default-out-of-range', `${at}/default`, `The default of "${prop.name}" is outside its range.`);
  });

  component.variants.forEach((variant, i) => {
    const at = `${base}/variants/${i}`;
    const prop = props.get(variant.propertyId);
    if (!prop || prop.type !== 'enum') return add('variant.property', `${at}/propertyId`, 'A variant must point at an enum property of this component.');
    variant.options.forEach((option, o) => {
      if (!prop.allowedValues.some((v) => v.value === option.value)) add('variant.value', `${at}/options/${o}/value`, `"${option.value}" is not an allowed value of "${prop.name}".`);
      styles(option.styles, `${at}/options/${o}/styles`);
    });
    for (const { value } of prop.allowedValues) if (!variant.options.some((o) => o.value === value)) add('variant.incomplete', `${at}/options`, `No styling for "${value}".`, 'warning');
  });

  component.states.forEach((state, i) => {
    const at = `${base}/states/${i}`;
    styles(state.styles, `${at}/styles`);
    if (state.trigger === 'property' && !(state.propertyId && props.has(state.propertyId))) add('state.property', `${at}/propertyId`, `State "${state.name}" is set by a property, so name an existing one.`);
    if (state.name === 'loading' && !component.accessibility.announcements.some((a) => a.stateId === state.id)) add('state.announcement', at, 'Loading state has no announcement for assistive technology.');
  });
  if (component.accessibility.keyboard.length > 0 && !component.states.some((s) => s.name === 'focus-visible')) add('accessibility.focus-visible', `${base}/states`, 'Keyboard-operable components need a focus-visible state.');

  component.slots.forEach((slot, i) => {
    part(slot.partId, `${base}/slots/${i}/partId`);
    slot.allowedComponentIds?.forEach((id, j) => bundle.components.some((c) => c.id === id) || add('reference.component', `${base}/slots/${i}/allowedComponentIds/${j}`, `Component "${id}" does not exist.`));
  });
  component.events.forEach((event, i) => event.suppressedInStateIds?.forEach((id, j) => states.has(id) || add('reference.state', `${base}/events/${i}/suppressedInStateIds/${j}`, `State "${id}" does not exist.`)));
  component.accessibility.announcements.forEach((a, i) => states.has(a.stateId) || add('reference.state', `${base}/accessibility/announcements/${i}/stateId`, `State "${a.stateId}" does not exist.`));

  component.accessibility.contrastPairs.forEach((pair, i) => {
    const at = `${base}/accessibility/contrastPairs/${i}`;
    const ids = [pair.foregroundTokenId, pair.backgroundTokenId];
    const missing = ids.filter((id) => !index.get(id));
    if (missing.length) return add('reference.token', at, `Token "${missing[0]}" does not exist.`);
    if (ids.some((id) => index.get(id)!.token.type !== 'color')) return add('token.type-mismatch', at, 'Contrast pairs need two colour tokens.');
    const modes = new Set(ids.flatMap((id) => index.get(id)!.collection.modes.map((m) => m.name)));
    for (const mode of modes) {
      const [fg, bg] = ids.map((id) => resolveToken(index, id, mode));
      if (!fg!.ok || !bg!.ok) continue;
      const ratio = contrastRatio(fg!.value.value as ColorValue, bg!.value.value as ColorValue);
      if (ratio === undefined) add('accessibility.contrast-unchecked', at, `Contrast for "${pair.context}" (${mode}) cannot be computed for this colour space.`, 'warning');
      else if (ratio < pair.minRatio) add('accessibility.contrast', at, `"${pair.context}" (${mode}) is ${ratio.toFixed(2)}:1, below ${pair.minRatio}:1.`);
    }
  });

  component.dependencies.forEach((dep, i) => {
    const at = `${base}/dependencies/${i}`;
    const target = bundle.components.find((c) => c.id === dep.componentId);
    if (!semver.validRange(dep.range)) add('dependency.range', `${at}/range`, `"${dep.range}" is not a version range.`);
    else if (!target) add(dep.kind === 'required' ? 'dependency.missing' : 'dependency.optional-missing', `${at}/componentId`, `Component "${dep.componentId}" is not in the project.`, dep.kind === 'required' ? 'error' : 'warning');
    else if (!semver.satisfies(target.version, dep.range)) add('dependency.version', `${at}/range`, `${target.name} is ${target.version}, which does not satisfy ${dep.range}.`);
  });

  component.documentation.examples.forEach((example, i) => {
    const at = `${base}/documentation/examples/${i}`;
    for (const [name, value] of Object.entries(example.props)) {
      const prop = byName.get(name);
      if (!prop) add('example.unknown-property', `${at}/props/${name}`, `"${name}" is not a property.`);
      else if (prop.type === 'enum' ? !prop.allowedValues.some((v) => v.value === value) : typeof value !== prop.type) add('example.value', `${at}/props/${name}`, `"${String(value)}" is not a valid ${name}.`);
    }
    for (const name of Object.keys(example.slots)) if (!component.slots.some((s) => s.name === name)) add('example.unknown-slot', `${at}/slots/${name}`, `"${name}" is not a slot.`);
    for (const prop of component.properties) if (prop.required && !(prop.name in example.props)) add('example.missing-property', `${at}/props`, `Required property "${prop.name}" is missing.`);
    for (const slot of component.slots) if (slot.required && !(slot.name in example.slots)) add('example.missing-slot', `${at}/slots`, `Required slot "${slot.name}" is empty.`);
  });
}

function checkDependencyCycles(bundle: Bundle, add: Add) {
  const edges = new Map(bundle.components.map((c) => [c.id as string, c.dependencies.filter((d) => d.kind === 'required').map((d) => d.componentId as string)]));
  const done = new Set<string>();
  const visit = (id: string, trail: string[]) => {
    if (trail.includes(id)) return add('dependency.cycle', '/components', `Required dependencies form a loop: ${[...trail.slice(trail.indexOf(id)), id].join(' → ')}.`);
    if (done.has(id)) return;
    edges.get(id)?.forEach((next) => visit(next, [...trail, id]));
    done.add(id);
  };
  [...edges.keys()].sort().forEach((id) => visit(id, []));
}
