import { describe, expect, it } from 'vitest';
import { demoProject } from '../samples/demo.ts';
import { buildPreview } from '../src/modules/preview/index.ts';

const bundle = demoProject();
const preview = (name: string, props = {}) => buildPreview({ bundle, componentId: bundle.components.find((c) => c.name === name)!.id, props })!.root;

describe('live preview', () => {
  it('carries the component’s focus styles for use on keyboard focus, not at rest', () => {
    const button = preview('Button');
    expect(button.focus).toHaveProperty('outline-width');
    expect(button.style).not.toHaveProperty('outline-width');
    expect(button.component).toMatchObject({ role: 'button', disabled: false, events: ['press'] });
  });
  it('gives the demo Button a hover style for every variant', () => {
    for (const variant of ['primary', 'secondary', 'ghost']) expect(preview('Button', { variant }).hover).toHaveProperty('box-shadow');
  });
  it('cannot be used while disabled or loading', () => {
    expect(preview('Button', { disabled: true }).component!.disabled).toBe(true);
    expect(preview('Button', { loading: true }).component!.disabled).toBe(true);
  });
});
