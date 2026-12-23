/** Generated code is type-checked and rendered, for every template component. */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { compileScript, parse } from '@vue/compiler-sfc';
import { renderToString } from '@vue/server-renderer';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as Vue from 'vue';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demoProject } from '../samples/demo.ts';
import { adapters } from '../src/modules/adapters/index.ts';

const bundle = demoProject();
const out = resolve('node_modules/.lattice-adapters');
const require = createRequire(import.meta.url);
const [react, vue] = adapters;
const files = (adapter: (typeof adapters)[number], id: string) => {
  const result = adapter.generate(bundle, id);
  if (!result.ok) throw new Error(result.error.message);
  return new Map(result.value.map((f) => [f.name, f.contents]));
};

function load(source: string): any {
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, verbatimModuleSyntax: false } }).outputText;
  const module = { exports: {} as any };
  const load = (id: string) => (id.endsWith('.css') ? {} : id === 'vue' ? Vue : require(id));
  new Function('require', 'module', 'exports', js)(load, module, module.exports);
  return module.exports;
}

const renderReact = (id: string, props: Record<string, unknown>) => {
  const name = bundle.components.find((c) => c.id === id)!.name;
  return renderToStaticMarkup(React.createElement(load(files(react!, id).get(`react/${name}.tsx`)!)[name], props));
};
const renderVue = async (id: string, props: Record<string, unknown>, slots: Record<string, string> = {}) => {
  const name = bundle.components.find((c) => c.id === id)!.name;
  const { descriptor, errors } = parse(files(vue!, id).get(`vue/${name}.vue`)!);
  expect(errors).toEqual([]);
  const component = load(compileScript(descriptor, { id, inlineTemplate: true, templateOptions: { ssr: false } }).content).default;
  const app = Vue.createSSRApp({ render: () => Vue.h(component, props, Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, () => v]))) });
  return renderToString(app);
};

describe('framework adapters', () => {
  beforeAll(() => {
    for (const component of bundle.components) {
      for (const [name, contents] of files(react!, component.id)) {
        mkdirSync(dirname(join(out, name)), { recursive: true });
        writeFileSync(join(out, name), contents);
      }
    }
  });
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it('generates React that type-checks in strict mode, with its examples', () => {
    const roots = bundle.components.flatMap((c) => [join(out, `react/${c.name}.tsx`), join(out, `react/${c.name}.example.tsx`)]);
    writeFileSync(join(out, 'css.d.ts'), "declare module '*.css';\n");
    const program = ts.createProgram([...roots, join(out, 'css.d.ts')], { strict: true, noEmit: true, noUnusedLocals: true, noUnusedParameters: true, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'], skipLibCheck: true });
    expect(ts.getPreEmitDiagnostics(program).map((d) => `${d.file?.fileName.split('/').at(-1)}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`)).toEqual([]);
  }, 60_000);

  it('renders every component in both frameworks', async () => {
    for (const component of bundle.components) {
      const props = component.name === 'Dialog' ? { open: true } : {};
      expect(renderReact(component.id, props)).toContain(`lx-`);
      expect(await renderVue(component.id, props)).toContain(`lx-`);
    }
  });

  it('maps properties, variants, states and accessibility', async () => {
    const button = renderReact('cmp_button', { label: 'Save', variant: 'ghost', loading: true });
    expect(button).toMatch(/<button type="button" class="lx-button" data-variant="ghost" data-size="md" data-loading="true" aria-busy="true"/);
    expect(button).toContain('aria-live="polite">Working</span>');
    const vueButton = await renderVue('cmp_button', { variant: 'ghost', disabled: true }, { label: 'Save' });
    expect(vueButton).toContain('data-variant="ghost"');
    expect(vueButton).toContain('disabled');
    expect(vueButton).toContain('Save');
    const tabs = renderReact('cmp_tabs', { selected: 'Activity' });
    expect(tabs).toContain('role="tablist"');
    expect(tabs).toMatch(/aria-selected="true" tabindex="0">Activity/);
    expect(renderReact('cmp_dialog', { open: false })).toBe('');
    expect(renderReact('cmp_text-input', { label: 'Email', invalid: true })).toMatch(/<label class="lx-text-input__label" for="(.+?)">Email<\/label><input class="lx-text-input__control" id="\1"[^>]+aria-invalid="true"/);
    expect(renderReact('cmp_icon-button', { label: 'Close' })).toContain('aria-label="Close"');
  });

  it('maps tokens to variables that the token sheet defines', () => {
    for (const component of bundle.components) {
      const generated = files(react!, component.id);
      const sheet = generated.get(`react/${component.name}.css`)!;
      const tokens = generated.get('react/tokens.css')!;
      for (const [, variable] of sheet.matchAll(/var\((--[a-z0-9-]+)\)/g)) expect(tokens).toContain(`${variable}:`);
    }
    expect(files(vue!, 'cmp_button').get('vue/Button.css')).toContain('.lx-button[data-variant="primary"]');
  });

  it('honours the implementation property map and says what it does not cover', () => {
    const mapped = structuredClone(bundle);
    const button = mapped.components.find((c) => c.id === 'cmp_button')!;
    button.implementations = [{ id: 'impl_button-react', framework: 'react', status: 'planned', exportName: 'ActionButton', importPath: '@acme/ui', propMap: { variant: 'appearance' } }];
    const result = react!.generate(mapped, 'cmp_button');
    expect(result.ok && result.value.find((f) => f.name === 'react/ActionButton.tsx')!.contents).toContain('data-variant={appearance}'.replace('variant', 'appearance'));
    expect(files(react!, 'cmp_dialog').get('react/Dialog.mapping.md')).toContain('Focus trapping');
  });

  it('keeps the Button output stable', async () => {
    await expect(files(react!, 'cmp_button').get('react/Button.tsx')).toMatchFileSnapshot('fixtures/adapters/Button.tsx.txt');
    await expect(files(vue!, 'cmp_button').get('vue/Button.vue')).toMatchFileSnapshot('fixtures/adapters/Button.vue.txt');
  });
});
