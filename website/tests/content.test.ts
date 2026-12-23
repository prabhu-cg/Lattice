import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { capabilities } from '../src/content/platform';
import { releases, statusLabels } from '../src/content/roadmap';
import { buttonSpec, facets } from '../src/content/spec';

describe('content', () => {
  it('has every release, each with a known status', () => {
    expect(releases.map((r) => r.version)).toEqual(['V1.0', 'V1.1', 'V1.5', 'V2.0', 'Later']);
    for (const r of releases) expect(statusLabels).toHaveProperty(r.status);
  });
  it('ties every capability to a release', () => {
    const ids = releases.map((r) => r.id);
    for (const c of capabilities) expect(ids).toContain(c.release);
  });
  it('has specification data for every explorer facet', () => {
    for (const f of facets) expect(buttonSpec).toHaveProperty(f.id);
  });
});

const css = readFileSync('src/styles/tokens.css', 'utf8');
const block = (selector: string) =>
  Object.fromEntries([...css.split(`${selector} {`)[1]!.split('}')[0]!.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!]));
const light = block(':root');
const dark = { ...light, ...block('.dark') };

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe.each([['light', light], ['dark', dark]])('%s theme contrast', (_, t) => {
  const text: [string, string][] = [
    ['foreground', 'background'], ['foreground', 'surface'], ['foreground', 'accent'],
    ['muted-foreground', 'background'], ['muted-foreground', 'surface'], ['muted-foreground', 'muted'],
    ['primary-text', 'background'], ['primary-text', 'surface'],
    ['primary-foreground', 'primary'], ['primary-foreground', 'primary-hover'], ['primary-foreground', 'secondary-accent'],
    ['code-key', 'surface'], ['code-string', 'surface'], ['code-value', 'surface'],
    ['success', 'success-soft'], ['warning', 'warning-soft'], ['destructive', 'destructive-soft'], ['destructive', 'background'],
    ['inverse-muted', 'inverse'],
  ];
  it.each(text)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
  it('control borders are at least 3:1', () => {
    expect(contrast(t.input!, t.background!)).toBeGreaterThanOrEqual(3);
  });
});

describe('token only rule', () => {
  it('keeps literal hex out of the shared stylesheet', () => {
    expect(readFileSync('src/styles/base.css', 'utf8')).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
