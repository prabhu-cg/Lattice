/** Shared by the functions: the one allowed browser origin, JSON replies, safe errors. */
import { Refused } from './billing.ts';

export const env = (name: string): string | undefined => Deno.env.get(name);

export function handler(run: (request: Request) => Promise<unknown>) {
  return async (request: Request): Promise<Response> => {
    const site = env('SITE_URL');
    const headers = { 'content-type': 'application/json', ...(site && { 'access-control-allow-origin': new URL(site).origin }), 'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info', vary: 'origin' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return new Response('{"error":"Use POST."}', { status: 405, headers });
    try {
      return new Response(JSON.stringify(await run(request)), { headers });
    } catch (error) {
      if (error instanceof Refused) return new Response(JSON.stringify({ error: error.message }), { status: error.status, headers });
      // Details stay in the function log; the caller learns nothing about the inside.
      console.error(error instanceof Error ? error.message : 'unknown error');
      return new Response('{"error":"Something went wrong."}', { status: 500, headers });
    }
  };
}
