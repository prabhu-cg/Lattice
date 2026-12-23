/** Prefix an internal path with the configured base (needed for subpath hosting). */
export function href(path: string): string {
  const base = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
  return path === '/' ? `${base}/` : `${base}${path}`;
}
