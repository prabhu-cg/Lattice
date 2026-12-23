/** Design Token Engine: indexing, alias resolution and colour contrast. */
export { contrastRatio } from './contrast.ts';
export { createTokenIndex, resolveToken, type ResolvedToken, type ResolveFailure, type TokenIndex } from './resolve.ts';
export { tokenPath, formatValue } from './format.ts';
