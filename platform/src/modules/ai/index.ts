/** Optional AI assistance. Nothing here runs unless the user supplies a provider and asks. */
export { createProvider, DEFAULT_ANTHROPIC_MODEL, endpoint, presets, ProviderError, type ModelRequest, type Provider, type ProviderConfig } from './providers.ts';
export { runTask, type Proposal, type Task } from './tasks.ts';
