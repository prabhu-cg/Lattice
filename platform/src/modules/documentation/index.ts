/** Documentation Generator contract (Phase 2). Output is derived from the specification only. */
import type { Result } from '../../shared/result.ts';
import type { Bundle } from '../specification/index.ts';
import type { ExportFile } from '../export/index.ts';

export interface DocumentationGenerator {
  generate(bundle: Bundle, componentId: string): Result<ExportFile[]>;
}
