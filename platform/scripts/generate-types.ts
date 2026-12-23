/** Generates TypeScript interfaces from the JSON Schemas, which are the source of truth. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compile } from 'json-schema-to-typescript';

const dir = 'schemas/1.1';
export const output = 'src/modules/specification/generated.ts';
type Json = Record<string, unknown>;

export async function generate(): Promise<string> {
  const roots: Record<string, string> = { workspace: 'Workspace', 'design-system': 'DesignSystem', 'token-collection': 'TokenCollection', component: 'Component', bundle: 'Bundle' };
  const defs: Json = {};
  // Merge every schema into one document and rewrite urn references to local ones.
  const local = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(local);
    if (!node || typeof node !== 'object') return node;
    return Object.fromEntries(Object.entries(node as Json).map(([key, value]) => {
      if (key !== '$ref' || typeof value !== 'string') return [key, local(value)];
      const [urn, pointer] = value.split('#');
      if (pointer) return [key, `#${pointer}`];
      return [key, `#/$defs/${roots[urn!.split(':').pop()!]}`];
    }));
  };
  for (const file of readdirSync(dir).sort()) {
    const { $defs = {}, $schema: _s, $id: _i, ...root } = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')) as Json & { $defs?: Json };
    Object.assign(defs, local($defs));
    const name = roots[file.replace('.schema.json', '')];
    if (name) defs[name] = local(root);
  }
  // The generator cannot express "unevaluatedProperties + oneOf"; give Token a precise shape.
  const token = defs.Token as Json;
  delete token.oneOf;
  delete token.unevaluatedProperties;
  token.additionalProperties = false;
  (token.properties as Json).values = { type: 'object', additionalProperties: { $ref: '#/$defs/TokenValue' } };

  (defs.CubicBezierValue as Json).tsType = '[number, number, number, number]';

  const all = { type: 'object', additionalProperties: false, properties: { bundle: { $ref: '#/$defs/Bundle' } }, required: ['bundle'], $defs: defs };
  return compile(all as never, 'SchemaRoot', {
    bannerComment: '/* Generated from schemas/1.1 by `npm run generate:types`. Do not edit. */',
    unreachableDefinitions: true,
    maxItems: -1,
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(output, await generate());
  console.log(`Wrote ${output}`);
}
