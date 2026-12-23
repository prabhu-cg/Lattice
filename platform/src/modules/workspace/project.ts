/** Creating, copying and renaming projects. Pure functions over the bundle. */
import { starterCollections } from '../foundations/index.ts';
import type { Bundle } from '../specification/index.ts';

const stamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
export const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(36).padStart(2, '0')).join('');

export function newProject(name: string, options: { starter: boolean; description?: string }): Bundle {
  const key = randomKey();
  const title = name.trim() || 'Untitled system';
  const collections = options.starter ? starterCollections() : [];
  return {
    schemaVersion: '1.2.0',
    kind: 'Bundle',
    workspace: { schemaVersion: '1.2.0', kind: 'Workspace', id: `wsp_${key}`, name: title, revision: 1, updatedAt: stamp(), designSystemIds: [`dsy_${key}`], ...(options.description && { description: options.description }) },
    designSystems: [{ schemaVersion: '1.2.0', kind: 'DesignSystem', id: `dsy_${key}`, name: title, version: '0.1.0', status: 'draft', tokenCollectionIds: collections.map((c) => c.id), componentIds: [], cssPrefix: 'ds' }],
    tokenCollections: collections,
    components: [],
  };
}

/** The same content under a new workspace identity. Every other id is preserved. */
export function copyProject(bundle: Bundle, name = `${bundle.workspace.name} copy`): Bundle {
  return { ...structuredClone(bundle), workspace: { ...structuredClone(bundle.workspace), id: `wsp_${randomKey()}`, name, revision: 1, updatedAt: stamp() } };
}
