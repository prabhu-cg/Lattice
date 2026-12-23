/** Export Engine. The canonical JSON export is implemented; other formats arrive in Phase 2. */
import type { Result } from '../../shared/result.ts';
import type { Bundle } from '../specification/index.ts';

export interface ExportFile {
  name: string;
  mediaType: string;
  contents: string;
}

export interface Exporter {
  id: 'lattice-json' | 'json-schema' | 'markdown' | 'dtcg' | 'css';
  export(bundle: Bundle): Result<ExportFile[]>;
}

export const canonicalJsonExporter: Exporter = {
  id: 'lattice-json',
  export: (bundle) => ({
    ok: true,
    value: [{ name: `${bundle.workspace.id.replace('wsp_', '')}.lattice.json`, mediaType: 'application/json', contents: `${JSON.stringify(bundle, null, 2)}\n` }],
  }),
};
