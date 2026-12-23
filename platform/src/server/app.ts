/**
 * The hosted service: MCP, documentation and packages over HTTP, read-only.
 * A request sees only the registries its token was granted; anything else does not exist.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { zipSync, strToU8 } from 'fflate';
import { createLatticeServer } from '../mcp/server.ts';
import { buildPackage, packageTypes, type PackageType } from '../modules/packages/index.ts';
import { buildSite } from '../modules/publishing/index.ts';
import { findRelease, openRegistry, type Registry } from '../modules/registry/index.ts';
import type { Config, Scope, TokenGrant } from './config.ts';

export const MAX_BODY = 64 * 1024;

export interface AuditEntry {
  time: string;
  client: string;
  token?: string;
  method: string;
  path: string;
  status: number;
  /** MCP method, tool and pinned version. Never arguments, results or credentials. */
  rpc?: string;
  tool?: string;
  release?: string;
  registry?: string;
}

export interface Dependencies {
  audit: (entry: AuditEntry) => void;
  /** Problems reading registry files. These stay on the server. */
  log?: (message: string) => void;
  now?: () => number;
}

const hash = (token: string) => createHash('sha256').update(token).digest();

function registryLoader(folder: string, log: (message: string) => void) {
  const cache = new Map<string, { stamp: string; registry?: Registry }>();
  return async (): Promise<Registry[]> => {
    const names = (await readdir(folder)).filter((f) => f.endsWith('.registry.json')).sort();
    const found: Registry[] = [];
    const ids = new Set<string>();
    for (const name of names) {
      const path = join(folder, name);
      const info = await stat(path);
      const stamp = `${info.mtimeMs}:${info.size}`;
      let entry = cache.get(path);
      if (entry?.stamp !== stamp) {
        const opened = await openRegistry(await readFile(path, 'utf8'));
        if (!opened.ok) log(`${name}: ${opened.error.message}`);
        entry = { stamp, ...(opened.ok && { registry: opened.value }) };
        cache.set(path, entry);
      }
      if (!entry.registry) continue;
      if (ids.has(entry.registry.id)) log(`${name}: a second registry with the id ${entry.registry.id} is ignored.`);
      else {
        ids.add(entry.registry.id);
        found.push(entry.registry);
      }
    }
    return found;
  };
}

function limiter(perMinute: number, now: () => number) {
  const windows = new Map<string, { start: number; count: number }>();
  return (key: string, cost = 1): number => {
    const time = now();
    if (windows.size > 10_000) for (const [k, w] of windows) if (time - w.start >= 60_000) windows.delete(k);
    let window = windows.get(key);
    if (!window || time - window.start >= 60_000) windows.set(key, (window = { start: time, count: 0 }));
    window.count += cost;
    return window.count > perMinute ? Math.ceil((window.start + 60_000 - time) / 1000) : 0;
  };
}

const headers = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'private, no-store', 'X-Frame-Options': 'DENY' };
const reply = (status: number, body = '', extra: Record<string, string> = {}) => new Response(body || null, { status, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8', ...extra } });
const notFound = () => reply(404, 'Not found.');

export function createApp(config: Config, dependencies: Dependencies) {
  const now = dependencies.now ?? Date.now;
  const load = registryLoader(config.registries, dependencies.log ?? (() => {}));
  const limit = limiter(config.requestsPerMinute, now);
  const failures = limiter(10, now);
  const grants = config.tokens.map((grant) => ({ grant, digest: Buffer.from(grant.hash.slice(7), 'hex') }));

  const mcp = createMcpHandler((context) => {
    const registries = (context.authInfo?.extra?.registries ?? []) as Registry[];
    return createLatticeServer({
      registries,
      load: async (version) => ({
        errors: [],
        projects: registries.flatMap((registry) => {
          const release = findRelease(registry, version);
          return release ? [{ file: registry.id, bundle: release.bundle, registry, version: release.version }] : [];
        }),
      }),
    });
  });

  /** Bearer for programs; Basic with the token as the password for browsers. */
  function identify(request: Request): { grant?: TokenGrant; presented: boolean } {
    const header = request.headers.get('authorization') ?? '';
    const bearer = header.match(/^Bearer\s+(\S+)$/i)?.[1];
    const basic = header.match(/^Basic\s+(\S+)$/i)?.[1];
    const token = bearer ?? (basic ? Buffer.from(basic, 'base64').toString().split(':').slice(1).join(':') : undefined);
    if (!token) return { presented: Boolean(header) };
    const digest = hash(token);
    let grant: TokenGrant | undefined;
    // Every grant is compared, so timing does not say which one matched.
    for (const g of grants) if (timingSafeEqual(g.digest, digest)) grant = g.grant;
    if (grant?.expiresAt && Date.parse(grant.expiresAt) <= now()) grant = undefined;
    return { ...(grant && { grant }), presented: true };
  }

  const visible = (all: Registry[], grant: TokenGrant) => all.filter((r) => grant.workspaces.includes(r.workspaceId) && (!grant.registries || grant.registries.includes(r.id)));

  async function route(request: Request, client: string, entry: AuditEntry): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('origin');
    // A web page must not reach this server through someone's browser unless it was allowed.
    if (origin && origin !== url.origin && !config.allowedOrigins.includes(origin)) return reply(403, 'This origin is not allowed.');
    if (url.pathname === '/health') return reply(200, 'ok');

    const [, area, registryId, ...rest] = url.pathname.split('/');
    const scope: Scope | undefined = area === 'mcp' ? 'mcp' : area === 'docs' ? 'docs' : area === 'packages' ? 'packages' : undefined;
    if (!scope) return notFound();
    if (request.method !== 'GET' && !(scope === 'mcp' && request.method === 'POST')) return reply(405, 'This service is read-only.', { Allow: scope === 'mcp' ? 'GET, POST' : 'GET' });

    const { grant, presented } = identify(request);
    if (!grant) {
      if (scope === 'docs' && !presented && config.publicDocs) {
        const registry = (await load()).find((r) => r.id === registryId && r.visibility === 'public');
        const wait = registry ? limit(`anonymous:${client}`) : 0;
        if (wait) return reply(429, 'Too many requests.', { 'Retry-After': String(wait) });
        if (registry) return docs(registry, rest, url);
      }
      const wait = presented ? failures(client) : 0;
      if (wait) return reply(429, 'Too many attempts.', { 'Retry-After': String(wait) });
      return reply(401, 'A valid token is required.', { 'WWW-Authenticate': scope === 'mcp' ? 'Bearer' : 'Basic realm="Lattice", charset="UTF-8"' });
    }
    entry.token = grant.id;
    const wait = limit(`token:${grant.id}`);
    if (wait) return reply(429, 'Too many requests.', { 'Retry-After': String(wait) });
    if (!grant.scopes.includes(scope)) return reply(403, `This token does not have the "${scope}" scope.`);
    const registries = visible(await load(), grant);

    if (scope === 'mcp') {
      let body: unknown;
      if (request.method === 'POST') {
        const text = await request.text();
        if (text.length > MAX_BODY) return reply(413, 'The request is too large.');
        try {
          body = JSON.parse(text);
        } catch {
          return reply(400, 'Not JSON.');
        }
        const messages = Array.isArray(body) ? body : [body];
        // A batch counts as many requests as it holds.
        if (messages.length > 20) return reply(413, 'Too many messages in one request.');
        if (messages.length > 1 && limit(`token:${grant.id}`, messages.length - 1)) return reply(429, 'Too many requests.', { 'Retry-After': '60' });
        const calls = messages as { method?: unknown; params?: { name?: unknown; arguments?: { version?: unknown; design_system?: unknown } } }[];
        const join_ = (values: unknown[]) => values.filter((v): v is string => typeof v === 'string').map((v) => v.slice(0, 80)).join(',') || undefined;
        Object.assign(entry, { rpc: join_(calls.map((m) => m?.method)), tool: join_(calls.map((m) => m?.params?.name)), release: join_(calls.map((m) => m?.params?.arguments?.version)), registry: join_(calls.map((m) => m?.params?.arguments?.design_system)) });
      }
      return mcp.fetch(new Request(request.url, { method: request.method, headers: request.headers, ...(body !== undefined && { body: JSON.stringify(body) }) }), {
        authInfo: { token: '', clientId: grant.id, scopes: grant.scopes, extra: { registries } },
        ...(body !== undefined && { parsedBody: body }),
      });
    }

    const registry = registries.find((r) => r.id === registryId);
    if (!registry) return notFound();
    entry.registry = registry.id;
    if (scope === 'docs') return docs(registry, rest, url);

    const [version, type] = [rest[0], rest[1]?.replace(/\.zip$/, '')];
    const release = findRelease(registry, version);
    if (!release || rest.length !== 2 || !packageTypes.includes(type as PackageType)) return notFound();
    const built = await buildPackage(registry, release, type as PackageType);
    if (!built.ok) return reply(422, built.error.message);
    entry.release = release.version;
    const zip = zipSync(Object.fromEntries(built.value.files.map((f) => [f.name, strToU8(f.contents)])));
    return new Response(zip as Uint8Array<ArrayBuffer>, { headers: { ...headers, 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${registry.id}-${release.version.replace(/[^\w.+-]/g, '')}-${type}.zip"` } });
  }

  const sites = new WeakMap<Registry, Map<string, { mediaType: string; contents: string }>>();
  function docs(registry: Registry, rest: string[], url: URL): Response {
    // A trailing slash keeps the relative links on the pages working.
    if (!rest.length) return reply(308, '', { Location: `${url.pathname}/` });
    let site = sites.get(registry);
    if (!site) sites.set(registry, (site = new Map(buildSite(registry).map((f) => [f.name, f]))));
    // Only names that were generated can be served; nothing is read from disk by path.
    let path: string;
    try {
      path = decodeURIComponent(rest.join('/'));
    } catch {
      return notFound();
    }
    const file = site.get(path === '' || path.endsWith('/') ? `${path}index.html` : path);
    return file ? new Response(file.contents, { headers: { ...headers, 'Content-Type': `${file.mediaType}; charset=utf-8` } }) : notFound();
  }

  return async function handle(request: Request, client: string): Promise<Response> {
    const entry: AuditEntry = { time: new Date(now()).toISOString(), client, method: request.method, path: new URL(request.url).pathname.slice(0, 200), status: 500 };
    let response: Response;
    try {
      response = await route(request, client, entry);
    } catch (error) {
      dependencies.log?.(`Request failed: ${(error as Error).message}`);
      response = reply(500, 'Something went wrong.');
    }
    entry.status = response.status;
    if (entry.path !== '/health') dependencies.audit(entry);
    return response;
  };
}
