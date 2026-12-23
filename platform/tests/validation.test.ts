import { describe, expect, it } from 'vitest';
import { acme } from '../samples/acme/index.ts';
import { validateDocument, validateProject } from '../src/modules/validation/index.ts';

type Loose = any; // tests deliberately build invalid documents
const broken = (change: (b: Loose) => void) => {
  const copy = structuredClone(acme) as Loose;
  change(copy);
  return validateProject(copy);
};
const button = (b: Loose) => b.components[0];
const token = (b: Loose, id: string) => b.tokenCollections[0].tokens.find((t: Loose) => t.id === id);

describe('sample project', () => {
  it('is valid with no warnings', () => {
    expect(validateProject(acme)).toEqual({ valid: true, issues: [] });
  });
  it.each(acme.components.map((c) => [c.name, c] as const))('%s is valid against the component schema', (_, component) => {
    expect(validateDocument(component, 'Component').issues).toEqual([]);
  });
});

describe('schema errors', () => {
  it.each<[string, (b: Loose) => void]>([
    ['an unknown field', (b) => (button(b).colour = 'red')],
    ['a missing required field', (b) => delete button(b).accessibility],
    ['a token value of the wrong shape', (b) => (token(b, 'tok_space-1').values.mod_light = '4px')],
    ['a dimension unit DTCG does not allow', (b) => (token(b, 'tok_space-1').values.mod_light = { value: 1, unit: 'em' })],
    ['a token name containing a dot', (b) => (token(b, 'tok_space-1').path = ['space.1'])],
    ['a future format version', (b) => (b.schemaVersion = '2.0.0')],
  ])('rejects %s', (_, change) => {
    const report = broken(change);
    expect(report.valid).toBe(false);
    expect(report.issues[0]!.code).toMatch(/^schema\./);
  });
});

describe('semantic rules', () => {
  it.each<[string, (b: Loose) => void]>([
    ['id.duplicate', (b) => (button(b).anatomy[1].id = 'part_button-label')],
    ['reference.missing', (b) => b.designSystems[0].componentIds.push('cmp_ghost')],
    ['reference.token', (b) => (button(b).styles[0].tokenId = 'tok_nope')],
    ['reference.part', (b) => (button(b).styles[0].partId = 'part_nope')],
    ['token.type-mismatch', (b) => (button(b).styles[0].tokenId = 'tok_focus')],
    ['token.alias-cycle', (b) => (token(b, 'tok_amber-500').values = { mod_light: { ref: 'tok_action-primary' } })],
    ['token.alias-missing', (b) => (token(b, 'tok_action-primary').values.mod_light = { ref: 'tok_gone' })],
    ['token.alias-type-mismatch', (b) => (token(b, 'tok_action-primary').values.mod_light = { ref: 'tok_space-1' })],
    ['token.no-default', (b) => (token(b, 'tok_white').values = { mod_dark: token(b, 'tok_white').values.mod_light })],
    ['token.duplicate-path', (b) => (token(b, 'tok_space-2').path = ['space', '1'])],
    ['token.path-is-group', (b) => (token(b, 'tok_space-2').path = ['space'])],
    ['accessibility.contrast', (b) => (token(b, 'tok_action-on-primary').values.mod_light = { ref: 'tok_white' })],
    ['accessibility.focus-visible', (b) => (button(b).states = button(b).states.filter((s: Loose) => s.name !== 'focus-visible'))],
    ['state.announcement', (b) => (button(b).accessibility.announcements = [])],
    ['property.default-not-allowed', (b) => (button(b).properties[0].default = 'loud')],
    ['variant.value', (b) => (button(b).variants[0].options[0].value = 'loud')],
    ['dependency.version', (b) => (b.components[2].dependencies[0].range = '^2.0.0')],
    ['dependency.cycle', (b) => {
      b.components[2].dependencies[0].kind = 'required';
      button(b).dependencies.push({ id: 'dep_button-card', componentId: 'cmp_card', range: '^1.0.0', kind: 'required' });
    }],
    ['example.value', (b) => (button(b).documentation.examples[0].props.variant = 'loud')],
    ['example.missing-slot', (b) => delete button(b).documentation.examples[0].slots.label],
  ])('reports %s', (code, change) => {
    expect(broken(change).issues.map((i) => i.code)).toContain(code);
  });

  it('gives the same report for the same input', () => {
    const change = (b: Loose) => (b.components.forEach((c: Loose) => (c.styles[0].tokenId = 'tok_nope')));
    expect(broken(change)).toEqual(broken(change));
  });
});
