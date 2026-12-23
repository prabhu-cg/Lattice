/** Registry: immutable releases, semantic versions, comparison and dependency resolution. */
export { atLeast, canonical, compare, highest, nextVersion } from './diff.ts';
export { keepsHistory, openRegistry, verifyRegistry } from './file.ts';
export { digest, gitBlobSha, sha256 } from './hash.ts';
export { deprecate, findRelease, latest, newRegistry, planRelease, publish, releaseHash, type Plan } from './publish.ts';
export { changelog, closure, componentVersions, discover, referencePattern, resolveReference, tokensUsed, type Entry, type Resolved } from './query.ts';
export { registryStore, type RegistryStore } from './store.ts';
export type { Change, DeprecationNotice, Level, Registry, Release } from './types.ts';
