/** Workspace Management. Phase 0 defines the persistence contract; the IndexedDB adapter arrives in Phase 1. */
import type { Result } from '../../shared/result.ts';
import type { Bundle } from '../specification/index.ts';

export interface ProjectSummary {
  workspaceId: string;
  name: string;
  revision: number;
  updatedAt: string;
}

export interface ProjectRepository {
  list(): Promise<Result<ProjectSummary[]>>;
  load(workspaceId: string): Promise<Result<Bundle>>;
  /** Fails with storage.conflict when expectedRevision is stale (another tab saved first). */
  save(bundle: Bundle, expectedRevision: number): Promise<Result<ProjectSummary>>;
  remove(workspaceId: string): Promise<Result<void>>;
}
