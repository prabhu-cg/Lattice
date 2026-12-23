import { describe, expect, it } from 'vitest';
import { healthReport, openUsage, recordReview, scanUsage } from '../src/modules/governance/index.ts';
import { validateDocument } from '../src/modules/validation/index.ts';
import { byName, demo, edited, twoReleases } from './distribution.fixtures.ts';

const button = byName(demo, 'Button');
const review = { componentId: button.id, kind: 'accessibility' as const, result: 'passed' as const, reviewer: 'Sam', at: '2026-12-23T10:00:00Z' };
const state = (bundle: typeof demo) => healthReport(bundle).humanReview.find((r) => r.componentId === button.id && r.kind === 'accessibility')!.state;

describe('health report', () => {
  it('never reports a human review that nobody recorded', () => {
    expect(healthReport(demo).humanReview.every((r) => r.state === 'none')).toBe(true);
  });

  it('keeps a review until the component changes', () => {
    const reviewed = recordReview(demo, review);
    expect(validateDocument(reviewed, 'Bundle').valid).toBe(true);
    expect(state(reviewed)).toBe('passed');
    expect(state(edited(reviewed, (b) => void (byName(b, 'Button').version = '9.0.0')))).toBe('passed');
    expect(state(edited(reviewed, (b) => void (byName(b, 'Button').description = 'Different.')))).toBe('stale');
  });

  it('finds missing documentation, drift and use of deprecated components', async () => {
    const thin = edited(demo, (b) => {
      byName(b, 'Button').documentation.whenToUse = [];
      byName(b, 'Button').status = 'deprecated';
    });
    const { automated } = healthReport(thin);
    expect(automated.missingDocumentation.find((f) => f.subject === 'Button')!.message).toContain('when to use');
    expect(automated.deprecated.map((f) => f.subject)).toContain('Card');
    const { registry } = await twoReleases();
    expect(healthReport(thin, { registry }).drift!.changes.length).toBeGreaterThan(0);
  });
});

describe('adoption', () => {
  it('counts component tags and ignores plain HTML', () => {
    const usage = scanUsage(['<Button/> <Button variant="x">a</Button> <button>plain</button>', '<icon-button></icon-button> <ButtonGroup/>'], demo);
    expect(usage.components).toEqual({ Button: { files: 1, instances: 2 }, IconButton: { files: 1, instances: 1 } });
    expect(healthReport(demo, { usage }).adoption![0]).toMatchObject({ name: 'Button', instances: 2 });
    expect(openUsage(JSON.stringify(usage)).ok).toBe(true);
    expect(openUsage('{"kind":"Usage","scanned":1,"components":{"A":{"files":"x"}}}').ok).toBe(false);
  });
});
