/** A registry: published, immutable releases of one design system. */
import type { Bundle } from '../specification/index.ts';

export type Level = 'major' | 'minor' | 'patch';

export interface Change {
  kind: 'component' | 'token' | 'system' | 'brand';
  id: string;
  name: string;
  type: 'added' | 'removed' | 'changed' | 'deprecated';
  level: Level;
  details: string[];
}

export interface Release {
  version: string;
  publishedAt: string;
  notes: string;
  migrationNotes: string;
  changes: Change[];
  /** The design system exactly as published. Never edited afterwards. */
  bundle: Bundle;
  /** SHA-256 of everything above. */
  hash: string;
}

/** Recorded on the registry, so a release never has to change to say something is deprecated. */
export interface DeprecationNotice {
  componentId: string;
  name: string;
  reason: string;
  replacementId?: string;
  /** The newest release when the notice was made. */
  since: string;
  at: string;
}

export interface Registry {
  kind: 'Registry';
  formatVersion: '1.0.0';
  id: string;
  /** The workspace whose releases these are. Access to a hosted registry is granted by workspace. */
  workspaceId: string;
  name: string;
  description: string;
  visibility: 'private' | 'public';
  revision: number;
  releases: Release[];
  deprecations: DeprecationNotice[];
}
