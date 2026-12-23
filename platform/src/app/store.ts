/** One open project: undo history, structural safety and autosave to IndexedDB. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Bundle } from '../modules/specification/index.ts';
import { validateDocument } from '../modules/validation/index.ts';
import { indexedDbRepository } from '../modules/workspace/index.ts';

export const repository = indexedDbRepository();

export type SaveStatus = 'saved' | 'saving' | 'error' | 'conflict';

/** Returns a message when the change was refused. */
export type Apply = (next: Bundle) => string | undefined;

interface History {
  past: Bundle[];
  bundle: Bundle;
  future: Bundle[];
}

export function useProject(workspaceId: string) {
  const [history, setHistory] = useState<History>();
  const [loadError, setLoadError] = useState<string>();
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string>();
  const latest = useRef<Bundle>(undefined);
  const saved = useRef<Bundle>(undefined);
  const revision = useRef(0);
  const saving = useRef(false);
  const blocked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (saving.current || blocked.current) return;
    saving.current = true;
    // Edits made while a write is in flight are written by the next turn of the loop.
    while (latest.current && latest.current !== saved.current) {
      const writing = latest.current;
      const result = await repository.save(writing, revision.current);
      if (!result.ok) {
        blocked.current = result.error.code === 'storage.conflict';
        setStatus(blocked.current ? 'conflict' : 'error');
        setSaveError(result.error.message);
        break;
      }
      revision.current = result.value.revision;
      saved.current = writing;
      if (latest.current === writing) {
        setStatus('saved');
        setSaveError(undefined);
      }
    }
    saving.current = false;
  }, []);

  const load = useCallback(async () => {
    const result = await repository.load(workspaceId);
    if (!result.ok) return setLoadError(result.error.message);
    revision.current = result.value.workspace.revision;
    latest.current = saved.current = result.value;
    blocked.current = false;
    setStatus('saved');
    setSaveError(undefined);
    setLoadError(undefined);
    setHistory({ past: [], bundle: result.value, future: [] });
  }, [workspaceId]);

  useEffect(() => {
    void load();
    const hidden = () => void flush();
    const leaving = (event: BeforeUnloadEvent) => {
      (document.activeElement as HTMLElement | null)?.blur();
      if (latest.current !== saved.current) {
        void flush();
        event.preventDefault();
      }
    };
    addEventListener('pagehide', hidden);
    document.addEventListener('visibilitychange', hidden);
    addEventListener('beforeunload', leaving);
    return () => {
      removeEventListener('pagehide', hidden);
      document.removeEventListener('visibilitychange', hidden);
      removeEventListener('beforeunload', leaving);
      void flush();
    };
  }, [load, flush]);

  const commit = useCallback((next: History) => {
    latest.current = next.bundle;
    setHistory(next);
    if (!blocked.current) setStatus('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 300);
  }, [flush]);

  const current = useRef<History>(undefined);
  current.current = history;

  const apply: Apply = useCallback((bundle) => {
    const h = current.current;
    if (!h) return 'The project is not open.';
    // Editing never produces a file that could not be read back.
    const report = validateDocument(bundle, 'Bundle');
    if (!report.valid) {
      const issue = report.issues[0]!;
      return `That change was not applied: ${issue.path.split('/').slice(-2).join(' ')} ${issue.message}.`;
    }
    const next = { past: [...h.past.slice(-49), h.bundle], bundle, future: [] };
    current.current = next;
    commit(next);
    return undefined;
  }, [commit]);

  const undo = useCallback(() => {
    const h = current.current;
    const previous = h?.past.at(-1);
    if (h && previous) commit((current.current = { past: h.past.slice(0, -1), bundle: previous, future: [h.bundle, ...h.future] }));
  }, [commit]);

  const redo = useCallback(() => {
    const h = current.current;
    const following = h?.future[0];
    if (h && following) commit((current.current = { past: [...h.past, h.bundle], bundle: following, future: h.future.slice(1) }));
  }, [commit]);

  return { bundle: history?.bundle, loadError, status, saveError, apply, undo, redo, canUndo: Boolean(history?.past.length), canRedo: Boolean(history?.future.length), reload: load, retry: flush };
}
