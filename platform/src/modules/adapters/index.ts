/** Framework Adapter contract (Phase 4). Adapters read the model and never add facts to it. */
import type { Result } from '../../shared/result.ts';
import type { Bundle, ComponentImplementation } from '../specification/index.ts';
import type { ExportFile } from '../export/index.ts';

export interface FrameworkAdapter {
  framework: ComponentImplementation['framework'];
  generate(bundle: Bundle, componentId: string): Result<ExportFile[]>;
}
