import { fail, ok, type Result } from './result.ts';

export interface ParseLimits {
  maxBytes: number;
  maxDepth: number;
}

export const defaultLimits: ParseLimits = { maxBytes: 5 * 1024 * 1024, maxDepth: 40 };
const forbidden = new Set(['__proto__', 'constructor', 'prototype']);

/** The only way untrusted JSON enters the system. */
export function parseJson(text: string, limits: ParseLimits = defaultLimits): Result<unknown> {
  if (new TextEncoder().encode(text).byteLength > limits.maxBytes) return fail('parse.too-large', `The file is larger than ${Math.round(limits.maxBytes / 1024 / 1024)} MB.`);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return fail('parse.invalid-json', `The file is not valid JSON. ${(error as Error).message.replace(/\.?$/, '.')}`);
  }
  const stack: [unknown, number][] = [[value, 0]];
  while (stack.length) {
    const [node, depth] = stack.pop()!;
    if (!node || typeof node !== 'object') continue;
    if (depth > limits.maxDepth) return fail('parse.too-deep', `The file is nested more than ${limits.maxDepth} levels deep.`);
    for (const [key, child] of Object.entries(node)) {
      if (forbidden.has(key)) return fail('parse.forbidden-key', `The key "${key}" is not allowed.`);
      stack.push([child, depth + 1]);
    }
  }
  return ok(value);
}
