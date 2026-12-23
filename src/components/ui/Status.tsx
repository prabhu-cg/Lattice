import { releaseById, statusLabels, type ReleaseId, type Status } from '../../content/roadmap';

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`status status--${status}`}>{statusLabels[status]}</span>;
}

/** Status of whatever release delivers a capability, so it is never written twice. */
export function ReleaseBadge({ release }: { release: ReleaseId }) {
  const r = releaseById(release);
  return <span className={`status status--${r.status}`}>{`${statusLabels[r.status]}, ${r.version}`}</span>;
}
