import { describe, expect, it } from 'vitest';
import { can, merge, publishBlock, roles } from '../src/modules/collaboration/index.ts';
import { validateProject } from '../src/modules/validation/index.ts';
import { byName, demo, edited } from './distribution.fixtures.ts';

describe('merge', () => {
  it('combines edits to different things', () => {
    const mine = edited(demo, (b) => void (byName(b, 'Button').description = 'Mine.'));
    const theirs = edited(demo, (b) => void (byName(b, 'Card').description = 'Theirs.'));
    const { bundle, conflicts } = merge(demo, mine, theirs);
    expect(conflicts).toEqual([]);
    expect([byName(bundle, 'Button').description, byName(bundle, 'Card').description]).toEqual(['Mine.', 'Theirs.']);
    expect(validateProject(bundle).issues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('asks when both changed the same value, and applies the choice', () => {
    const mine = edited(demo, (b) => void (byName(b, 'Button').description = 'Mine.'));
    const theirs = edited(demo, (b) => void (byName(b, 'Button').description = 'Theirs.'));
    const first = merge(demo, mine, theirs);
    expect(first.conflicts).toMatchObject([{ label: 'Button › description', mine: 'Mine.', theirs: 'Theirs.' }].map((c) => ({ mine: c.mine, theirs: c.theirs })));
    expect(first.conflicts[0]!.label).toContain('Button');
    const chosen = merge(demo, mine, theirs, { [first.conflicts[0]!.path]: 'theirs' });
    expect(chosen.conflicts).toEqual([]);
    expect(byName(chosen.bundle, 'Button').description).toBe('Theirs.');
  });

  it('keeps additions from both sides and honours an uncontested deletion', () => {
    const drop = (name: string) => edited(demo, (b) => {
      const id = byName(b, name).id;
      b.components = b.components.filter((c) => c.id !== id);
      b.designSystems[0]!.componentIds = b.designSystems[0]!.componentIds.filter((x) => x !== id);
    });
    const { bundle, conflicts } = merge(demo, drop('Card'), edited(demo, (b) => void (b.brands = [{ id: 'brand_x', name: 'X', overrides: [], variants: [] }])));
    expect(conflicts).toEqual([]);
    expect(bundle.components.some((c) => c.name === 'Card')).toBe(false);
    expect(bundle.brands).toHaveLength(1);
  });

  it('reports a deletion against an edit', () => {
    const gone = edited(demo, (b) => void (b.components = b.components.filter((c) => c.name !== 'Card')));
    const changed = edited(demo, (b) => void (byName(b, 'Card').description = 'Still needed.'));
    expect(merge(demo, gone, changed).conflicts).toHaveLength(1);
  });
});

describe('permissions', () => {
  it('gives no role more than the one above it where they are ranked', () => {
    expect(roles.filter((r) => can(r, 'edit'))).toEqual(['owner', 'admin', 'editor']);
    expect(can(undefined, 'view')).toBe(false);
  });

  it('blocks publishing without approval of the same revision', () => {
    expect(publishBlock('editor', 2, false, [])).toBeDefined();
    expect(publishBlock('admin', 2, true, [{ revision: 1, status: 'approved' }])).toContain('not been approved');
    expect(publishBlock('admin', 2, true, [{ revision: 2, status: 'approved' }])).toBeUndefined();
  });
});
