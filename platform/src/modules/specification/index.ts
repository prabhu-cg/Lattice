/** Canonical Specification Engine: the model types, format version and migrations. */
export type * from './generated.ts';
export { CURRENT_SCHEMA_VERSION, migrate, migrations, type Migration } from './migrate.ts';
export { schemas } from './schemas.ts';
export { applyBrand, brandChain, brandsOf } from './brands.ts';
export { canonical, fingerprint } from './fingerprint.ts';
