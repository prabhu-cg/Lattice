/** Framework adapters. They read the model, never add facts to it, and say what they cannot map. */
import { fail, ok, type Result } from '../../shared/result.ts';
import { blockingIssues, css, type ExportFile } from '../export/index.ts';
import type { Bundle, Component } from '../specification/index.ts';
import { mappingDocument, plan, stylesheet, type Plan } from './plan.ts';
import { reactContent, reactEvent, reactExample, reactSource } from './react.ts';
import { vueContent, vueEvent, vueExample, vueSource } from './vue.ts';

export interface FrameworkAdapter {
  framework: 'react' | 'vue';
  label: string;
  generate(bundle: Bundle, componentId: string): Result<ExportFile[]>;
}

const file = (name: string, mediaType: string, contents: string): ExportFile => ({ name, mediaType, contents });

function adapter(framework: 'react' | 'vue', label: string, source: (p: Plan) => ExportFile[]): FrameworkAdapter {
  return {
    framework,
    label,
    generate(bundle, componentId) {
      const component: Component | undefined = bundle.components.find((c) => c.id === componentId);
      if (!component) return fail('validation.failed', 'That component is not in the project.');
      const issues = blockingIssues(bundle, componentId);
      if (issues.length) return fail('validation.failed', `Fix ${issues.length} ${issues.length === 1 ? 'error' : 'errors'} before generating code. First: ${issues[0]!.message}`, issues);
      const names = [...component.properties.map((p) => p.name), ...component.slots.map((s) => s.name), ...component.events.map((e) => e.name)];
      const unsafe = names.find((n) => !/^[A-Za-z_$][\w$]*$/.test(n));
      if (unsafe) return fail('validation.failed', `"${unsafe}" is not a usable identifier. Rename it before generating code.`);
      const tokens = css(bundle);
      if (!tokens.ok) return tokens;
      const p = plan(component, framework);
      return ok([...source(p), file(`${framework}/${p.name}.css`, 'text/css', stylesheet(bundle, p)), file(`${framework}/${p.name}.mapping.md`, 'text/markdown', mappingDocument(bundle, p, label as 'React' | 'Vue', framework === 'react' ? reactContent : vueContent, framework === 'react' ? reactEvent : vueEvent)), file(`${framework}/tokens.css`, 'text/css', tokens.value)]);
    },
  };
}

export const adapters: FrameworkAdapter[] = [
  adapter('react', 'React', (p) => [file(`react/${p.name}.tsx`, 'text/plain', reactSource(p)), file(`react/${p.name}.example.tsx`, 'text/plain', reactExample(p))]),
  adapter('vue', 'Vue', (p) => [file(`vue/${p.name}.vue`, 'text/plain', vueSource(p)), file(`vue/${p.name}.example.vue`, 'text/plain', vueExample(p))]),
];
