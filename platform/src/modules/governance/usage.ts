/**
 * Adoption, measured by reading a consumer's source on their machine. Nothing is
 * collected from running applications and nothing is sent anywhere.
 */
import { parseJson } from '../../shared/json.ts';
import { fail, ok, type Result } from '../../shared/result.ts';
import type { Bundle } from '../specification/index.ts';

export interface Usage {
  kind: 'Usage';
  formatVersion: '1.0.0';
  scanned: number;
  components: Record<string, { files: number; instances: number }>;
}

export function scanUsage(sources: Iterable<string>, bundle: Bundle): Usage {
  const patterns = bundle.components.map((c) => {
    const kebab = c.name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    // <Button, or <icon-button in templates. A single word in lower case would match plain HTML.
    return [c.name, new RegExp(`<(?:${c.name}${kebab.includes('-') ? `|${kebab}` : ''})(?=[\\s/>])`, 'g')] as const;
  });
  const usage: Usage = { kind: 'Usage', formatVersion: '1.0.0', scanned: 0, components: {} };
  for (const source of sources) {
    usage.scanned++;
    for (const [name, pattern] of patterns) {
      const instances = source.match(pattern)?.length ?? 0;
      if (!instances) continue;
      const entry = (usage.components[name] ??= { files: 0, instances: 0 });
      entry.files++;
      entry.instances += instances;
    }
  }
  return usage;
}

export function openUsage(text: string): Result<Usage> {
  const parsed = parseJson(text);
  if (!parsed.ok) return parsed;
  const u = parsed.value as Partial<Usage>;
  const valid = u?.kind === 'Usage' && typeof u.scanned === 'number' && u.components && Object.values(u.components).every((e) => Number.isInteger(e?.files) && Number.isInteger(e?.instances));
  return valid ? ok(u as Usage) : fail('validation.failed', 'Not a Lattice usage report.');
}
