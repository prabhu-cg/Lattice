/**
 * Stands in for Supabase in the browser tests. The requests are the ones the real
 * client sends; they run against the real migration in an in-process Postgres, so
 * the access rules under test are the ones that ship. Only sign-in is faked.
 */
import type { BrowserContext, Route } from '@playwright/test';
import { database, type Person } from '../tests/database.fixtures.ts';

const name = /^[a-z_]+$/;
const safe = (value: string) => {
  if (!name.test(value)) throw new Error(`Unexpected identifier ${value}`);
  return value;
};

export async function fakeSupabase() {
  const db = await database();
  const people = new Map<string, Person>();
  let queue: Promise<unknown> = Promise.resolve();
  // One connection, so one request at a time.
  const serial = <T>(work: () => Promise<T>) => (queue = queue.then(work, work)) as Promise<T>;

  const person = async (email: string) => {
    let found = people.get(email);
    if (!found) people.set(email, (found = await db.person(email.split('@')[0]!)));
    return found;
  };
  const session = (who: Person) => {
    const part = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const expires_at = Math.floor(Date.now() / 1000) + 3600;
    const user = { id: who.id, email: who.email, aud: 'authenticated', role: 'authenticated' };
    return { access_token: `${part({ alg: 'HS256' })}.${part({ sub: who.id, email: who.email, exp: expires_at })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at, user };
  };
  const caller = (route: Route): Person => {
    const token = route.request().headers().authorization?.split('.')[1];
    const email = token && (JSON.parse(Buffer.from(token, 'base64url').toString()) as { email: string }).email;
    const found = email ? people.get(email) : undefined;
    if (!found) throw Object.assign(new Error('permission denied'), { code: '42501' });
    return found;
  };

  async function rest(route: Route, url: URL) {
    const table = url.pathname.split('/').pop()!;
    const request = route.request();
    if (url.pathname.includes('/rpc/')) {
      const args = Object.entries((request.postDataJSON() ?? {}) as Record<string, unknown>);
      const sql = `select public.${safe(table)}(${args.map(([k], i) => `${safe(k)} => $${i + 1}`).join(', ')}) as result`;
      return (await db.as<{ result: unknown }>(caller(route), sql, args.map(([, v]) => (v && typeof v === 'object' ? JSON.stringify(v) : v))))[0]!.result;
    }
    const select = url.searchParams.get('select') ?? '*';
    const where: string[] = [];
    const params: unknown[] = [];
    let tail = '';
    for (const [key, value] of url.searchParams) {
      if (key === 'select') continue;
      if (key === 'order') tail = ` order by ${value.split(',').map((o) => { const [column, direction] = o.split('.'); return `${safe(column!)} ${direction === 'desc' ? 'desc' : 'asc'}`; }).join(', ')}${tail}`;
      else if (key === 'limit') tail += ` limit ${Number(value)}`;
      else {
        params.push(value.replace(/^eq\./, ''));
        where.push(`t.${safe(key)} = $${params.length}`);
      }
    }
    const embed = select.match(/organisations\(id,\s*name\)/);
    const columns = embed
      ? `t.role, (select jsonb_build_object('id', o.id, 'name', o.name) from public.organisations o where o.id = t.org_id) as organisations`
      : select === '*' ? '*' : select.split(',').map((c) => safe(c.trim())).join(', ');
    const rows = await db.as(caller(route), `select ${columns} from public.${safe(table)} t${where.length ? ` where ${where.join(' and ')}` : ''}${tail}`, params);
    return request.headers().accept?.includes('pgrst.object') ? rows[0] : rows;
  }

  const attach = (context: BrowserContext) =>
    context.route('https://cloud.test/**', async (route) => {
      const url = new URL(route.request().url());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const reply = (status: number, body: unknown) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body ?? null) });
      if (route.request().method() === 'OPTIONS') return reply(200, {});
      try {
        await serial(async () => {
          if (url.pathname === '/auth/v1/otp') return reply(200, {});
          if (url.pathname === '/auth/v1/verify') return reply(200, session(await person((route.request().postDataJSON() as { email: string }).email)));
          if (url.pathname.startsWith('/auth/v1/logout')) return reply(204, null);
          return reply(200, await rest(route, url));
        });
      } catch (error) {
        const { message, code } = error as Error & { code?: string };
        await reply(400, { message, code });
      }
    });

  return { db, attach };
}
