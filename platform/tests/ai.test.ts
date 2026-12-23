import { describe, expect, it } from 'vitest';
import { createProvider, endpoint, runTask, type Provider } from '../src/modules/ai/index.ts';
import { validateProject } from '../src/modules/validation/index.ts';
import { byName, demo, edited } from './distribution.fixtures.ts';

const replies = (reply: unknown): Provider => async () => reply;
const docs = { summary: 'Shows a price.', whenToUse: ['Plans.'], whenNotToUse: [], do: [], dont: [] };
const a11y = { role: 'group', nameSource: 'The heading.', focus: 'Not focusable.', keyboard: [{ keys: ['Enter'], action: 'Opens it.' }], requirements: [] };
const generated = { name: 'price tag', description: 'Shows a price.', category: 'data-display', props: [{ name: 'Amount', type: 'number', values: [], description: 'The price.', required: true }, { name: 'tone', type: 'enum', values: ['plain', 'sale'], description: 'Emphasis.', required: false }, { name: 'bad', type: 'enum', values: [], description: '', required: false }], slots: [], events: [], documentation: docs, accessibility: a11y, notes: [] };
const errors = (bundle: typeof demo) => validateProject(bundle).issues.filter((i) => i.severity === 'error');

describe('AI proposals', () => {
  it('rebuilds a generated component into a valid, unapproved draft', async () => {
    const before = structuredClone(demo);
    const proposal = await runTask(replies(generated), demo, { kind: 'generate', description: 'a price' });
    const made = byName(proposal.next!, 'PriceTag');
    expect(made).toMatchObject({ status: 'draft', version: '0.1.0' });
    expect(made.properties.map((p) => p.name)).toEqual(['amount', 'tone']);
    expect(errors(proposal.next!)).toEqual([]);
    expect(proposal.changes).toMatchObject([{ type: 'added', name: 'PriceTag' }]);
    expect(demo).toEqual(before);
  });

  it('survives a hostile or empty reply', async () => {
    const proposal = await runTask(replies({ name: '<script>', category: 'nonsense', props: 'no', status: 'stable', __proto__: { a: 1 } }), demo, { kind: 'generate', description: 'x' });
    expect(errors(proposal.next!)).toEqual([]);
    expect(proposal.next!.components.at(-1)).toMatchObject({ name: 'Script', status: 'draft', category: 'layout' });
  });

  it('adds only new properties and never rewrites existing documentation', async () => {
    const button = byName(demo, 'Button');
    const added = await runTask(replies({ props: [{ name: 'disabled', type: 'boolean' }, { name: 'href', type: 'string' }] }), demo, { kind: 'improve', componentId: button.id, focus: 'properties' });
    expect(byName(added.next!, 'Button').properties.length).toBe(button.properties.length + 1);
    expect(errors(added.next!)).toEqual([]);
    const written = await runTask(replies({ documentation: docs }), demo, { kind: 'improve', componentId: button.id, focus: 'documentation' });
    expect(written.next).toBeUndefined();
    const empty = edited(demo, (b) => void (byName(b, 'Button').documentation.whenToUse = []));
    const filled = await runTask(replies({ documentation: docs }), empty, { kind: 'improve', componentId: button.id, focus: 'documentation' });
    expect(byName(filled.next!, 'Button').documentation.whenToUse).toEqual(['Plans.']);
  });

  it('ignores token mappings that name things that do not exist', async () => {
    const bare = edited(demo, (b) => void (byName(b, 'Button').styles = []));
    const proposal = await runTask(replies({ bindings: [{ part: 'container', cssProperty: 'background-color', token: 'color.action.primary' }, { part: 'container', cssProperty: 'gap', token: 'color.action.primary' }, { part: 'nowhere', cssProperty: 'color', token: 'nope' }], notes: [] }), bare, { kind: 'tokens', componentId: byName(demo, 'Button').id });
    expect(byName(proposal.next!, 'Button').styles).toHaveLength(1);
    expect(proposal.notes).toHaveLength(2);
  });

  it('keeps advice as text only', async () => {
    const proposal = await runTask(replies({ advice: [{ subject: 'Card', message: 'Merge it.' }] }), demo, { kind: 'review', focus: 'consolidate' });
    expect(proposal.next).toBeUndefined();
    expect(proposal.advice).toHaveLength(1);
  });
});

describe('providers', () => {
  it('sends a key only over https, or to this machine', () => {
    expect(endpoint('http://localhost:11434/v1/')).toBe('http://localhost:11434/v1/chat/completions');
    for (const bad of ['http://example.com/v1', 'ftp://x', 'nonsense', 'https://user:pw@example.com', 'https://example.com/v1?key=1']) expect(() => endpoint(bad)).toThrow();
  });

  it('calls a compatible endpoint and never echoes the key in an error', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const reply = (status: number) => createProvider({ kind: 'openai-compatible', apiKey: 'test-key', model: 'm', baseUrl: 'https://example.com/v1' }, async (url, init) => {
      seen.push({ url: String(url), init: init! });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }] }), { status });
    });
    const request = { system: 's', prompt: 'p', schema: {} };
    await expect(reply(200)(request)).resolves.toEqual({ ok: true });
    expect((seen[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer test-key');
    await expect(reply(401)(request)).rejects.toThrow(/^(?!.*test-key)/);
  });
});
