/** Preview Renderer contract (Phase 2). Renders from the specification only, never from user HTML. */
import type { Bundle, PropertyValue } from '../specification/index.ts';

export interface PreviewRequest {
  bundle: Bundle;
  componentId: string;
  props: Record<string, PropertyValue>;
  stateName?: string;
  mode?: string;
}

export interface PreviewRenderer<Output> {
  render(request: PreviewRequest): Output;
}
