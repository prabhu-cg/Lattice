/** Hosted server configuration. Everything is closed unless this file opens it. */
import { parseJson } from '../shared/json.ts';

export const scopes = ['mcp', 'docs', 'packages'] as const;
export type Scope = (typeof scopes)[number];

export interface TokenGrant {
  id: string;
  /** sha256:… of the token. The token itself is never stored. */
  hash: string;
  /** Workspaces whose registries this token can see. There is no wildcard. */
  workspaces: string[];
  /** Narrows the grant to some of those registries. */
  registries?: string[];
  scopes: Scope[];
  expiresAt?: string;
}

export interface Config {
  registries: string;
  tokens: TokenGrant[];
  requestsPerMinute: number;
  allowedOrigins: string[];
  /** Lets anyone read the documentation of registries marked public. MCP and packages always need a token. */
  publicDocs: boolean;
  auditLog?: string;
}

export function readConfig(text: string): Config {
  const parsed = parseJson(text);
  if (!parsed.ok) throw new Error(parsed.error.message);
  const c = parsed.value as Partial<Config>;
  const strings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');
  if (typeof c?.registries !== 'string') throw new Error('"registries" must be the folder that holds *.registry.json files.');
  if (!Array.isArray(c.tokens)) throw new Error('"tokens" must be a list.');
  for (const t of c.tokens) {
    if (typeof t.id !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(t.hash)) throw new Error('Each token needs an "id" and a "hash" of the form sha256:….');
    if (!strings(t.workspaces) || !t.workspaces.length) throw new Error(`Token ${t.id} needs at least one workspace.`);
    if (!strings(t.scopes) || t.scopes.some((s) => !scopes.includes(s))) throw new Error(`Token ${t.id}: scopes are ${scopes.join(', ')}.`);
    if (t.registries !== undefined && !strings(t.registries)) throw new Error(`Token ${t.id}: "registries" must be a list.`);
    if (t.expiresAt !== undefined && Number.isNaN(Date.parse(t.expiresAt))) throw new Error(`Token ${t.id}: "expiresAt" is not a date.`);
  }
  if (c.requestsPerMinute !== undefined && !(c.requestsPerMinute > 0)) throw new Error('"requestsPerMinute" must be above zero.');
  return { registries: c.registries, tokens: c.tokens, requestsPerMinute: c.requestsPerMinute ?? 120, allowedOrigins: c.allowedOrigins ?? [], publicDocs: c.publicDocs === true, ...(c.auditLog && { auditLog: c.auditLog }) };
}
