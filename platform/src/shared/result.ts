/** Expected failures are values. Exceptions are reserved for programmer errors. */
export type ErrorCode = 'parse.invalid-json' | 'parse.invalid-yaml' | 'parse.too-large' | 'parse.too-deep' | 'parse.forbidden-key' | 'migration.unsupported-version' | 'migration.no-path' | 'validation.failed' | 'storage.unavailable' | 'storage.conflict';

export interface LatticeError {
  code: ErrorCode;
  message: string;
  detail?: unknown;
}

export type Result<T, E = LatticeError> = { ok: true; value: T } | { ok: false; error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const fail = (code: ErrorCode, message: string, detail?: unknown): Result<never> => ({ ok: false, error: { code, message, detail } });
