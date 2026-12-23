import { useState } from 'react';

/** One slow or fallible thing at a time, with its error where the user can see it. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const run = async (work: () => Promise<string | void>) => {
    setBusy(true);
    setError(undefined);
    setDone(undefined);
    try {
      setDone((await work()) || undefined);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  const notices = (
    <>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {done && <p className="notice notice--done" role="status">{done}</p>}
    </>
  );
  return { busy, run, notices, setError };
}
