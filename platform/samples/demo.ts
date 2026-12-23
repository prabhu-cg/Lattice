/** The demonstration project: the starter foundations plus every template. Deterministic. */
import { starterCollections } from '../src/modules/foundations/index.ts';
import type { Bundle } from '../src/modules/specification/index.ts';
import { addFromTemplate, templates } from '../src/modules/studio/index.ts';

const at = '2026-12-23T00:00:00Z';

export function demoProject(): Bundle {
  const collections = starterCollections();
  let bundle: Bundle = {
    schemaVersion: '1.1.0',
    kind: 'Bundle',
    workspace: { schemaVersion: '1.1.0', kind: 'Workspace', id: 'wsp_demo', name: 'Meridian UI (demo)', description: 'A complete example system built from the Lattice templates.', revision: 1, updatedAt: at, designSystemIds: ['dsy_meridian'] },
    designSystems: [{ schemaVersion: '1.1.0', kind: 'DesignSystem', id: 'dsy_meridian', name: 'Meridian UI', version: '1.0.0', status: 'draft', tokenCollectionIds: collections.map((c) => c.id), componentIds: [], cssPrefix: 'md' }],
    tokenCollections: collections,
    components: [],
  };
  for (const template of templates) {
    if (!bundle.components.some((c) => c.name === template.name)) bundle = addFromTemplate(bundle, template.id, at).bundle;
  }
  return bundle;
}
