import { CircleCheck } from 'lucide-react';
import type { Bundle } from '../../modules/specification/index.ts';
import type { Issue } from '../../modules/validation/index.ts';
import { Chip, Table, plural } from '../ui.tsx';

/** Where an issue lives, in words and as a link to the editor that fixes it. */
export function locate(issue: Issue, bundle: Bundle, base: string) {
  const [, area, i, sub, j] = issue.path.split('/');
  if (area === 'components') {
    const c = bundle.components[Number(i)];
    if (c) return { label: c.name, href: `${base}/components/${c.id}` };
  }
  if (area === 'tokenCollections') {
    const c = bundle.tokenCollections[Number(i)];
    const t = sub === 'tokens' ? c?.tokens[Number(j)] : undefined;
    if (c) return { label: t ? t.path.join('.') : c.name, href: `${base}/foundations/${c.category}${t ? `/${t.id}` : ''}` };
  }
  return { label: 'Project', href: `${base}/settings` };
}

export function Validation({ issues, bundle, base }: { issues: Issue[]; bundle: Bundle; base: string }) {
  const errors = issues.filter((i) => i.severity === 'error').length;
  return (
    <>
      <div className="page-head"><h1>Validation</h1></div>
      {issues.length === 0 ? (
        <div className="clear">
          <CircleCheck size={28} aria-hidden="true" />
          <p><strong>No errors and no warnings.</strong> The structure, references, token aliases, contrast pairs and dependencies all check out. The project can be exported.</p>
        </div>
      ) : (
        <>
          <p className="lead">{plural(errors, 'error')} and {plural(issues.length - errors, 'warning')}. Errors block export; warnings do not.</p>
          <Table label="Validation issues" head={['Severity', 'Problem', 'Where', 'Rule']} rows={issues.map((i) => {
            const at = locate(i, bundle, base);
            return [<Chip kind={i.severity}>{i.severity === 'error' ? 'Error' : 'Warning'}</Chip>, i.message, <a href={at.href}>{at.label}</a>, <code className="muted">{i.code}</code>];
          })} />
        </>
      )}
    </>
  );
}
