/** Component Studio contract (Phase 1). Edits are commands so they can be validated and undone. */
import type { Result } from '../../shared/result.ts';
import type { Component } from '../specification/index.ts';

export interface ComponentCommand {
  label: string;
  apply(component: Component): Result<Component>;
}
