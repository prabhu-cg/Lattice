import { CircleCheck } from 'lucide-react';
import type { Bundle } from '../../modules/specification/index.ts';
import type { ValidationReport } from '../../modules/validation/index.ts';
import { Chip, plural, Table } from '../ui.tsx';

export function Validation({ report, bundle }: { report: ValidationReport; bundle?: Bundle }) {
  const errors = report.issues.filter((i) => i.severity === 'error').length;
  const warnings = report.issues.length - errors;
  return (
    <>
      <header className="title">
        <h1>Validation</h1>
        {errors > 0 && <Chip kind="error">{plural(errors, 'error')}</Chip>}
        {warnings > 0 && <Chip kind="warning">{plural(warnings, 'warning')}</Chip>}
      </header>
      {!bundle && <p className="notice">The file’s structure is wrong, so it cannot be browsed yet. Fix the items below and open it again.</p>}
      {report.issues.length === 0 && bundle ? (
        <div className="clear">
          <CircleCheck size={32} aria-hidden="true" />
          <p><strong>No issues.</strong> Checked {plural(bundle.components.length, 'component')} and {plural(bundle.tokenCollections.reduce((n, c) => n + c.tokens.length, 0), 'token')}.</p>
          <p className="muted">This shows the declared requirements are complete and consistent. It does not replace testing the built component.</p>
        </div>
      ) : (
        <Table label="Validation issues" head={['Severity', 'Problem', 'Where']} rows={report.issues.map((i) => [
          <Chip kind={i.severity}>{i.severity === 'error' ? 'Error' : 'Warning'}</Chip>,
          <><span>{i.message}</span><br /><code className="muted">{i.code}</code></>,
          <code>{i.path}</code>,
        ])} />
      )}
    </>
  );
}
