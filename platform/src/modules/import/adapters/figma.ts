/** Figma REST responses (GET file, GET local variables), from saved files or a live request. */
import type { TokenType, TokenValue } from '../../specification/index.ts';
import { parseJson } from '../../../shared/json.ts';
import { camel, draftComponent, emptyDraft, pascal, type Draft, type InputFile, type PropertyInput } from '../draft.ts';

const round = (n: number) => Math.round(n * 1e6) / 1e6;

function readVariables(meta: any, draft: Draft, file: string) {
  const collections = meta.variableCollections ?? {};
  const byId = meta.variables ?? {};
  for (const variable of Object.values<any>(byId)) {
    if (variable.deletedButReferenced) continue;
    const at = `${file}: ${variable.name}`;
    const collection = collections[variable.variableCollectionId];
    const scopes: string[] = variable.scopes ?? [];
    const type: TokenType | undefined =
      variable.resolvedType === 'COLOR' ? 'color'
      : variable.resolvedType === 'FLOAT' ? (scopes.includes('FONT_WEIGHT') ? 'fontWeight' : scopes.includes('OPACITY') ? 'number' : 'dimension')
      : variable.resolvedType === 'STRING' && scopes.includes('FONT_FAMILY') ? 'fontFamily'
      : undefined;
    if (!type) {
      draft.diagnostics.push({ severity: 'warning', at, message: `${variable.resolvedType} variables have no token type, so it is left out.` });
      continue;
    }
    if (type === 'dimension' && !scopes.some((s) => /SIZE|GAP|RADIUS|WIDTH|HEIGHT|SPACING/.test(s))) draft.diagnostics.push({ severity: 'warning', at, message: 'Figma does not say what this number measures; it is read as pixels.' });
    const values: Record<string, TokenValue> = {};
    for (const mode of collection?.modes ?? []) {
      const raw = variable.valuesByMode?.[mode.modeId];
      if (raw === undefined) continue;
      const modeName = collection.modes.length === 1 ? 'default' : /dark/i.test(mode.name) ? 'dark' : /light/i.test(mode.name) ? 'light' : mode.name;
      if (raw?.type === 'VARIABLE_ALIAS') values[modeName] = { ref: raw.id };
      else if (type === 'color' && typeof raw?.r === 'number') values[modeName] = { colorSpace: 'srgb', components: [round(raw.r), round(raw.g), round(raw.b)], ...(raw.a < 1 && { alpha: round(raw.a) }) };
      else if (type === 'dimension' && typeof raw === 'number') values[modeName] = { value: round(raw), unit: 'px' };
      else if ((type === 'number' || type === 'fontWeight') && typeof raw === 'number') values[modeName] = round(raw);
      else if (type === 'fontFamily' && typeof raw === 'string') values[modeName] = [raw];
      else draft.diagnostics.push({ severity: 'warning', at, message: `The ${mode.name} value has a form that cannot be read (for example a colour composed with a separate opacity).` });
    }
    draft.tokens.push({
      key: variable.id,
      path: String(variable.name).split('/').map((s) => s.trim().replace(/[.{}]/g, '-').replace(/^\$+/, '')).filter(Boolean),
      type, values, at,
      tier: Object.values(values).length && Object.values(values).every((v) => typeof v === 'object' && 'ref' in v) ? 'semantic' : 'global',
      ...(variable.description && { description: variable.description }),
    });
  }
}

interface Found { node: any; variants: any[] }

function readFile(data: any, draft: Draft, file: string, now: string) {
  const found: Found[] = [];
  /** Which drafted component each Figma component node belongs to. */
  const owner = new Map<string, any>();
  const walk = (node: any) => {
    if (node?.type === 'COMPONENT_SET') {
      found.push({ node, variants: node.children ?? [] });
      for (const child of node.children ?? []) owner.set(child.id, node);
      return;
    }
    if (node?.type === 'COMPONENT') {
      found.push({ node, variants: [node] });
      owner.set(node.id, node);
      return;
    }
    for (const child of node?.children ?? []) walk(child);
  };
  walk(data.document);
  const keyOf = (node: any) => `cmp_${pascal(node.name).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}`;

  for (const { node, variants } of found) {
    const at = `${file}: ${node.name}`;
    const meta = data.componentSets?.[node.id] ?? data.components?.[node.id] ?? {};
    const props: PropertyInput[] = [];
    const slots: { name: string; accepts: 'component'; description?: string }[] = [];
    for (const [rawName, definition] of Object.entries<any>(node.componentPropertyDefinitions ?? {})) {
      const name = camel(rawName.replace(/#[\d:]+$/, ''));
      if (definition.type === 'VARIANT') {
        const options: string[] = definition.variantOptions ?? [];
        if (options.length === 2 && options.every((o) => /^(true|false)$/i.test(o))) props.push({ name, type: 'boolean', default: /^true$/i.test(String(definition.defaultValue)) });
        else props.push({ name, type: options.map(camel), default: camel(String(definition.defaultValue)) });
      } else if (definition.type === 'BOOLEAN') props.push({ name, type: 'boolean', default: Boolean(definition.defaultValue) });
      else if (definition.type === 'TEXT') props.push({ name, type: 'string', default: String(definition.defaultValue ?? '') });
      else slots.push({ name, accepts: 'component' });
    }
    const sample = variants[0] ?? node;
    const parts = (sample.children ?? []).slice(0, 20).map((child: any) => ({ name: child.name, description: `A ${String(child.type).toLowerCase()} layer in Figma.` }));
    const used = new Set<string>();
    const instances = (n: any) => {
      const target = n?.type === 'INSTANCE' ? owner.get(n.componentId) : undefined;
      if (target && target !== node) used.add(keyOf(target));
      for (const child of n?.children ?? []) instances(child);
    };
    variants.forEach(instances);
    const links = (meta.documentationLinks ?? []).map((l: any) => `- ${l.uri}`);
    const component = draftComponent(
      { name: node.name, ...(meta.description && { description: meta.description }), props, slots, parts, dependencyKeys: [...used], ...(links.length && { notes: `## Documentation links from Figma\n\n${links.join('\n')}` }) },
      'figma', at, now,
    );
    if (draft.components.some((c) => c.key === component.key)) {
      draft.diagnostics.push({ severity: 'warning', at, message: `A second component called ${component.component.name} is left out.` });
      continue;
    }
    draft.components.push(component);
    draft.diagnostics.push({ severity: 'warning', at, message: `The category "${component.component.category}" is a guess from the name.` });
  }
  if (found.length) draft.diagnostics.push({ severity: 'warning', at: file, message: 'Figma layer styling is not converted to token references. Add them in the studio.' });
}

export function readFigma(files: InputFile[], now: string): Draft {
  const draft = emptyDraft('figma');
  for (const file of files) {
    // Whole design files are far larger than other imports.
    const parsed = parseJson(file.contents, { maxBytes: 40 * 1024 * 1024, maxDepth: 200 });
    const data = parsed.ok ? (parsed.value as any) : undefined;
    if (data?.meta?.variables) readVariables(data.meta, draft, file.name);
    else if (data?.document) readFile(data, draft, file.name, now);
    else draft.diagnostics.push({ severity: 'error', at: file.name, message: parsed.ok ? 'This is not a Figma file response or a local-variables response.' : parsed.error.message });
  }
  return draft;
}

export type FigmaResult = { files: InputFile[]; diagnostics: Draft['diagnostics'] } | { error: string };

export const figmaFileKey = (input: string) => input.match(/figma\.com\/(?:file|design)\/([A-Za-z0-9]+)/)?.[1] ?? (/^[A-Za-z0-9]{10,}$/.test(input.trim()) ? input.trim() : undefined);

/** Fetches with the person's own token. The token is used for these requests and kept nowhere. */
export async function fetchFigma(key: string, token: string, request: typeof fetch = fetch): Promise<FigmaResult> {
  const diagnostics: Draft['diagnostics'] = [];
  const files: InputFile[] = [];
  const get = async (path: string, label: string) => {
    let response: Response;
    try {
      response = await request(`https://api.figma.com${path}`, { headers: { 'X-Figma-Token': token } });
    } catch {
      return { status: 0 as const };
    }
    if (response.ok) return { status: 200 as const, text: await response.text() };
    if (response.status === 429) return { status: 429 as const, wait: response.headers.get('Retry-After') };
    return { status: response.status, label };
  };
  const problem = (result: Awaited<ReturnType<typeof get>>) => {
    if (result.status === 0) return 'The browser could not reach the Figma API. It may not allow requests from a web page. Save the responses and import them as files instead.';
    if (result.status === 429) return `Figma's rate limit was reached.${'wait' in result && result.wait ? ` Try again in ${result.wait} seconds.` : ''} Lower seat types have very small limits.`;
    if (result.status === 403) return 'Figma refused the request. Check that the token is current, has the needed scope, and that you can open the file.';
    if (result.status === 404) return 'Figma has no file with that key that this token can see.';
    return `Figma answered with status ${result.status}.`;
  };
  const file = await get(`/v1/files/${encodeURIComponent(key)}`, 'file');
  if (file.status !== 200) return { error: problem(file) };
  files.push({ name: 'figma-file.json', contents: (file as { text: string }).text });
  const variables = await get(`/v1/files/${encodeURIComponent(key)}/variables/local`, 'variables');
  if (variables.status === 200) files.push({ name: 'figma-variables.json', contents: (variables as { text: string }).text });
  else diagnostics.push({ severity: 'warning', at: 'Figma variables', message: variables.status === 403 ? 'Variables were not read. Figma offers this API only to full members of Enterprise organisations, with the file_variables:read scope.' : `Variables were not read. ${problem(variables)}` });
  return { files, diagnostics };
}

