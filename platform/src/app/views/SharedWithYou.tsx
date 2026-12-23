import { useEffect, useState } from 'react';
import { checkout, type SharedProject } from '../../modules/cloud/index.ts';
import { links, useLinks } from '../sharing.ts';
import { repository } from '../store.ts';
import { useAction } from '../useAction.tsx';
import { useCloud } from './SignIn.tsx';

/** Team projects that have no copy on this computer yet. */
export function SharedWithYou({ here }: { here: string[] }) {
  const { client, session } = useCloud();
  const linked = useLinks();
  const [all, setAll] = useState<SharedProject[]>();
  const { busy, run, notices, setError } = useAction();
  useEffect(() => {
    if (client && session) void client.sharedProjects().then(setAll, (e: Error) => setError(`Could not check your teams. ${e.message}`));
  }, [client, session, setError]);

  if (!client || !session || !linked) return null;
  const present = new Set([...linked.values()].filter((l) => here.includes(l.localId)).map((l) => l.projectId));
  const elsewhere = (all ?? []).filter((p) => !present.has(p.id));
  const open = (project: SharedProject) => void run(async () => {
    const localId = await checkout(client.remote, repository, links, project.id);
    const link = await links.get(localId);
    if (link) await links.put({ ...link, orgName: project.team });
    location.hash = `#/p/${localId}/components`;
  });

  return (
    <>
      {notices}
      {elsewhere.length > 0 && (
        <section className="group" aria-labelledby="shared-with-you">
          <h2 id="shared-with-you">Shared with you</h2>
          <ul className="projects">
            {elsewhere.map((p) => (
              <li key={p.id}>
                <span className="export-name"><strong>{p.name}</strong><span className="muted">Shared with {p.team}</span></span>
                <button type="button" className="btn btn--outline btn--sm" disabled={busy} aria-label={`Open ${p.name}`} onClick={() => open(p)}>Open</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
