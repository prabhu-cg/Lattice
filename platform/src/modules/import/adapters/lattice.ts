/** Existing Lattice JSON or YAML: a project, a token collection or a component. Ids are kept. */
import { migrate, type Bundle, type Component, type TokenCollection } from '../../specification/index.ts';
import { validateDocument } from '../../validation/index.ts';
import { parseJson } from '../../../shared/json.ts';
import { emptyDraft, type Draft, type InputFile } from '../draft.ts';
import { isAlias } from '../../tokens/index.ts';

function addCollection(draft: Draft, collection: TokenCollection, file: string) {
  const name = new Map(collection.modes.map((m) => [m.id as string, m.name]));
  for (const token of collection.tokens) {
    draft.tokens.push({
      key: token.id,
      path: [...token.path],
      type: token.type,
      values: Object.fromEntries(Object.entries(token.values).map(([mode, value]) => [name.get(mode) ?? 'default', isAlias(value) ? { ref: value.ref } : value])),
      at: `${file}: ${token.path.join('.')}`,
      ...(token.description && { description: token.description }),
      ...(token.tier && { tier: token.tier }),
      ...(token.deprecated && { deprecated: token.deprecated.reason }),
    });
  }
}

export function readLattice(files: InputFile[]): Draft {
  const draft = emptyDraft('lattice');
  for (const file of files) {
    const fail = (message: string) => draft.diagnostics.push({ severity: 'error', at: file.name, message });
    const parsed = parseJson(file.contents);
    const migrated = parsed.ok ? migrate(parsed.value) : parsed;
    if (!migrated.ok) {
      fail(migrated.error.message);
      continue;
    }
    const doc = migrated.value as { kind?: string };
    if (doc.kind !== 'Bundle' && doc.kind !== 'Component' && doc.kind !== 'TokenCollection') {
      fail('Expected a Lattice project, component or token collection.');
      continue;
    }
    const report = validateDocument(doc, doc.kind);
    if (!report.valid) {
      for (const issue of report.issues.slice(0, 10)) fail(`${issue.path}: ${issue.message}`);
      continue;
    }
    const bundle = doc.kind === 'Bundle' ? (doc as unknown as Bundle) : undefined;
    for (const collection of bundle?.tokenCollections ?? (doc.kind === 'TokenCollection' ? [doc as unknown as TokenCollection] : [])) addCollection(draft, collection, file.name);
    for (const component of bundle?.components ?? (doc.kind === 'Component' ? [doc as unknown as Component] : [])) {
      draft.components.push({ key: component.id, component: structuredClone(component), missing: [], unsupported: [], at: `${file.name}: ${component.name}` });
    }
  }
  return draft;
}
