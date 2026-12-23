/** Web Crypto, which the browser and Node both provide. */
export async function digest(algorithm: 'SHA-256' | 'SHA-1', data: Uint8Array<ArrayBuffer>): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest(algorithm, data));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
export const sha256 = async (text: string) => `sha256:${await digest('SHA-256', new TextEncoder().encode(text))}`;
/** The id Git gives a file with this content. */
export function gitBlobSha(text: string): Promise<string> {
  const body = new TextEncoder().encode(text);
  const head = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length);
  all.set(head);
  all.set(body, head.length);
  return digest('SHA-1', all);
}
