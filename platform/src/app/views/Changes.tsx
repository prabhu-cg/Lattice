import type { Change } from '../../modules/registry/index.ts';
import { Chip, plural } from '../ui.tsx';

const groups = [['major', 'Breaking changes', 'error'], ['minor', 'Additions and changes', 'neutral'], ['patch', 'Fixes', 'neutral']] as const;

export function Changes({ changes }: { changes: Change[] }) {
  if (!changes.length) return <p className="empty-note">No differences in components or tokens.</p>;
  return (
    <>
      {groups.map(([level, heading, chip]) => {
        const items = changes.filter((c) => c.level === level);
        if (!items.length) return null;
        return (
          // Long lists of new tokens stay folded; breaking changes are never hidden.
          <details key={level} className="changes" open={level === 'major' || items.length <= 12}>
            <summary><strong>{heading}</strong> <Chip kind={chip}>{plural(items.length, 'item')}</Chip></summary>
            <ul>{items.map((c) => <li key={`${c.kind}-${c.id}`}><strong>{c.name}</strong> <span className="muted">{c.kind === 'system' ? 'design system' : c.kind}</span><br />{c.details.join(' ')}</li>)}</ul>
          </details>
        );
      })}
    </>
  );
}
