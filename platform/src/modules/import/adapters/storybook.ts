/** Storybook's published metadata: manifests/components.json (with props) or index.json (names only). */
import { parseJson } from '../../../shared/json.ts';
import { camel, draftComponent, emptyDraft, guessCategory, type Draft, type InputFile, type PropertyInput } from '../draft.ts';

const literal = (text: string) => text.match(/^['"](.*)['"]$/)?.[1];

interface Read { props: PropertyInput[]; slots: { name: string; required?: boolean; description?: string }[]; events: { name: string; description?: string }[]; unsupported: string[] }

/** Maps one react-docgen (or similar) prop. */
function readProp(name: string, info: any, out: Read) {
  const description: string | undefined = info?.description || undefined;
  const type = info?.tsType ?? info?.type ?? {};
  const typeName = String(type.name ?? '');
  const raw = String(type.raw ?? typeName);
  const required = Boolean(info?.required);
  const fallback = info?.defaultValue?.value as string | undefined;
  const base = { name, ...(description && { description }), required };
  if (/^on[A-Z]/.test(name) && /func|signature|=>/.test(`${typeName} ${raw}`)) return void out.events.push({ name: camel(name.slice(2)), ...(description && { description }) });
  if (/ReactNode|ReactElement|JSX\.Element|^node$|^element$/.test(raw)) return void out.slots.push({ name, required, ...(description && { description }) });
  const options = typeName === 'union' ? type.elements : typeName === 'enum' ? type.value : undefined;
  if (Array.isArray(options)) {
    const values = options.map((o: any) => literal(String(o.value ?? o.name)));
    if (values.every((v) => v !== undefined)) return void out.props.push({ ...base, type: values as string[], ...(fallback && { default: literal(fallback) ?? fallback }) });
  }
  if (typeName === 'boolean' || typeName === 'bool') return void out.props.push({ ...base, type: 'boolean', ...(fallback !== undefined && { default: fallback === 'true' }) });
  if (typeName === 'number') return void out.props.push({ ...base, type: 'number', ...(fallback !== undefined && Number.isFinite(Number(fallback)) && { default: Number(fallback) }) });
  if (typeName === 'string') return void out.props.push({ ...base, type: 'string', ...(fallback !== undefined && { default: literal(fallback) ?? fallback }) });
  out.unsupported.push(`${name}: ${raw || 'unknown type'}`);
}

export function readStorybook(files: InputFile[], now: string): Draft {
  const draft = emptyDraft('storybook');
  const add = (input: Parameters<typeof draftComponent>[0], at: string, unsupported: string[] = []) => {
    const found = draftComponent(input, 'storybook', at, now);
    if (draft.components.some((c) => c.key === found.key)) return void draft.diagnostics.push({ severity: 'warning', at, message: `A second component called ${found.component.name} is left out.` });
    found.unsupported.push(...unsupported);
    draft.components.push(found);
    draft.diagnostics.push({ severity: 'warning', at, message: `The category "${found.component.category}" is a guess from the name.` });
  };
  for (const file of files) {
    const parsed = parseJson(file.contents);
    const data = parsed.ok ? (parsed.value as any) : undefined;
    if (data?.components && typeof data.components === 'object') {
      for (const entry of Object.values<any>(data.components)) {
        const out: Read = { props: [], slots: [], events: [], unsupported: [] };
        for (const [name, info] of Object.entries<any>(entry?.reactDocgen?.props ?? {})) readProp(name, info, out);
        const name = String(entry?.name ?? entry?.id ?? '').split('/').at(-1)!;
        if (!name) continue;
        const snippets = (entry.stories ?? []).filter((s: any) => s?.snippet).slice(0, 5).map((s: any) => `### ${s.name}\n\n\`\`\`tsx\n${s.snippet}\n\`\`\``);
        if (!entry.reactDocgen?.props) draft.diagnostics.push({ severity: 'warning', at: `${file.name}: ${name}`, message: 'The manifest has no prop information for this component.' });
        add({ name, description: entry.description || entry.reactDocgen?.description, props: out.props, slots: out.slots, events: out.events, ...(snippets.length && { notes: `## Stories from Storybook\n\n${snippets.join('\n\n')}` }) }, `${file.name}: ${name}`, out.unsupported);
      }
    } else if (data?.entries && typeof data.entries === 'object') {
      const titles = new Set<string>(Object.values<any>(data.entries).filter((e) => e?.type !== 'docs' && typeof e?.title === 'string').map((e) => e.title));
      draft.diagnostics.push({ severity: 'warning', at: file.name, message: 'index.json lists stories only. It has no properties; import manifests/components.json to get them.' });
      for (const title of titles) {
        const segments = title.split('/');
        add({ name: segments.at(-1)!, category: guessCategory(title) }, `${file.name}: ${title}`);
      }
    } else {
      draft.diagnostics.push({ severity: 'error', at: file.name, message: parsed.ok ? 'This is neither a Storybook components manifest nor an index.json.' : parsed.error.message });
    }
  }
  return draft;
}
