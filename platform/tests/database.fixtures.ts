/** A real Postgres in the test process, with just enough of Supabase's auth around it. */
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const shim = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  -- Supabase opens new tables and functions to these roles by default; the migration must close them.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

export interface Person {
  id: string;
  email: string;
}

export async function database() {
  const db = new PGlite();
  await db.exec(shim);
  for (const file of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'));

  let count = 0;
  const person = async (name: string): Promise<Person> => {
    const p = { id: `00000000-0000-4000-8000-${String(++count).padStart(12, '0')}`, email: `${name}@example.test` };
    await db.query('insert into auth.users values ($1, $2)', [p.id, p.email]);
    return p;
  };
  /** Runs one statement as a signed-in person, an anonymous visitor or the service role. */
  const as = async <T = Record<string, unknown>>(who: Person | 'anon' | 'service', sql: string, params: unknown[] = []): Promise<T[]> => {
    const role = who === 'anon' ? 'anon' : who === 'service' ? 'service_role' : 'authenticated';
    const claims = typeof who === 'string' ? '' : JSON.stringify({ sub: who.id, email: who.email });
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
    await db.exec(`set role ${role}`);
    try {
      return (await db.query<T>(sql, params)).rows;
    } finally {
      await db.exec('reset role');
    }
  };
  const call = async <T = string>(who: Person | 'anon' | 'service', fn: string, ...args: unknown[]): Promise<T> =>
    (await as<{ result: T }>(who, `select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')}) as result`, args))[0]!.result;
  return { db, person, as, call };
}
