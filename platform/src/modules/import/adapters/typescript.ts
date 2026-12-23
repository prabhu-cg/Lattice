/** TypeScript prop interfaces, read from the syntax tree. The code is never compiled or run. */
import { parse } from '@babel/parser';
import { camel, draftComponent, emptyDraft, type Draft, type InputFile, type PropertyInput } from '../draft.ts';

const slotTypes = /^(React\.)?(ReactNode|ReactElement|JSX\.Element|VNode|Snippet)$/;

const nameOf = (node: any): string => (node?.type === 'TSQualifiedName' ? `${nameOf(node.left)}.${node.right.name}` : (node?.name ?? node?.value ?? ''));

const jsdoc = (node: any) => {
  const block = [...(node.leadingComments ?? [])].reverse().find((c: any) => c.type === 'CommentBlock' && c.value.startsWith('*'));
  if (!block) return {};
  const lines = block.value.split('\n').map((l: string) => l.replace(/^\s*\*+ ?/, '').trim());
  const text = lines.filter((l: string) => l && !l.startsWith('@')).join(' ').trim();
  const tag = (name: string) => lines.find((l: string) => l.startsWith(`@${name}`))?.slice(name.length + 1).trim();
  return { description: text || undefined, fallback: tag('default') ?? tag('defaultValue') };
};

export function readTypeScript(files: InputFile[], now: string): Draft {
  const draft = emptyDraft('typescript');
  for (const file of files) {
    let program: any;
    try {
      program = parse(file.contents, { sourceType: 'module', plugins: ['typescript', ...(file.name.endsWith('.ts') ? [] : ['jsx' as const])] }).program;
    } catch (error) {
      draft.diagnostics.push({ severity: 'error', at: file.name, message: `Not readable TypeScript. ${(error as Error).message}` });
      continue;
    }
    const declarations = program.body.map((n: any) => ({ node: n.type === 'ExportNamedDeclaration' ? n.declaration : n, outer: n })).filter((d: any) => d.node);
    const aliases = new Map<string, any>(declarations.filter((d: any) => d.node.type === 'TSTypeAliasDeclaration').map((d: any) => [d.node.id.name, d.node.typeAnnotation]));

    const literals = (type: any, seen = new Set<string>()): string[] | undefined => {
      if (type.type === 'TSLiteralType') return typeof type.literal.value === 'string' ? [type.literal.value] : undefined;
      if (type.type === 'TSUnionType') {
        const all = type.types.filter((t: any) => t.type !== 'TSUndefinedKeyword').map((t: any) => literals(t, seen));
        return all.every(Boolean) ? all.flat() : undefined;
      }
      const name = type.type === 'TSTypeReference' ? nameOf(type.typeName) : '';
      if (!aliases.has(name) || seen.has(name)) return undefined;
      return literals(aliases.get(name), new Set([...seen, name]));
    };

    let found = 0;
    for (const { node, outer } of declarations) {
      const name: string = node.id?.name ?? '';
      if (!name.endsWith('Props') || name === 'Props') continue;
      let members: any[] = [];
      const unsupported: string[] = [];
      if (node.type === 'TSInterfaceDeclaration') {
        members = node.body.body;
        for (const parent of node.extends ?? []) unsupported.push(`Properties inherited from ${nameOf(parent.expression ?? parent.id)}`);
      } else if (node.type === 'TSTypeAliasDeclaration') {
        const pieces = node.typeAnnotation.type === 'TSIntersectionType' ? node.typeAnnotation.types : [node.typeAnnotation];
        for (const piece of pieces) {
          if (piece.type === 'TSTypeLiteral') members.push(...piece.members);
          else unsupported.push(`Properties from ${piece.type === 'TSTypeReference' ? nameOf(piece.typeName) : 'a computed type'}`);
        }
      } else continue;

      const props: PropertyInput[] = [];
      const slots: { name: string; accepts?: 'component'; description?: string; required?: boolean }[] = [];
      const events: { name: string; description?: string }[] = [];
      for (const member of members) {
        const key = nameOf(member.key);
        if (!key) continue;
        const { description, fallback } = jsdoc(member);
        const about = description ? { description } : {};
        const required = !member.optional;
        const type = member.type === 'TSMethodSignature' ? { type: 'TSFunctionType' } : member.typeAnnotation?.typeAnnotation;
        if (!type) continue;
        if (type.type === 'TSFunctionType') {
          if (/^on[A-Z]/.test(key)) events.push({ name: camel(key.slice(2)), ...about });
          else unsupported.push(`${key}: a function that is not an on… event`);
          continue;
        }
        if (type.type === 'TSTypeReference' && slotTypes.test(nameOf(type.typeName))) {
          slots.push({ name: key, required, ...about });
          continue;
        }
        const values = literals(type);
        const base = { name: key, required, ...about };
        const text = fallback?.replace(/^['"`]|['"`]$/g, '');
        if (values) props.push({ ...base, type: values, ...(text !== undefined && { default: text }) });
        else if (type.type === 'TSBooleanKeyword') props.push({ ...base, type: 'boolean', ...(text !== undefined && { default: text === 'true' }) });
        else if (type.type === 'TSStringKeyword') props.push({ ...base, type: 'string', ...(text !== undefined && { default: text }) });
        else if (type.type === 'TSNumberKeyword') props.push({ ...base, type: 'number', ...(text !== undefined && { default: Number(text) }) });
        else unsupported.push(`${key}: a type that cannot be described (object, array, generic or imported)`);
      }
      const componentName = name.slice(0, -'Props'.length);
      const described = jsdoc(outer).description;
      const at = `${file.name}: ${name}`;
      const component = draftComponent({ name: componentName, ...(described && { description: described }), props, slots, events }, 'typescript', at, now);
      component.unsupported.push(...unsupported);
      draft.components.push(component);
      draft.diagnostics.push({ severity: 'warning', at, message: `The category "${component.component.category}" is a guess from the name.` });
      found++;
    }
    if (!found) draft.diagnostics.push({ severity: 'error', at: file.name, message: 'No interface or type named …Props was found.' });
  }
  return draft;
}
