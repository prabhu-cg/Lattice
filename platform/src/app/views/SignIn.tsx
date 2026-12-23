import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { CloudClient, CloudSession } from '../../modules/cloud/index.ts';
import { cloud, cloudEnabled } from '../cloud.ts';
import { useAction } from '../useAction.tsx';

const field = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? '').trim();

/** The client and who is signed in. `session` is undefined while checking and null when signed out. */
export function useCloud() {
  const [client, setClient] = useState<CloudClient>();
  const [session, setSession] = useState<CloudSession | null>();
  const [problem, setProblem] = useState<string>();
  const refresh = useCallback(async (c: CloudClient) => setSession((await c.session()) ?? null), []);
  useEffect(() => {
    if (!cloudEnabled) return;
    cloud().then(async (c) => { setClient(c); await refresh(c); }).catch((e: Error) => setProblem(e.message));
  }, [refresh]);
  return { client, session, setSession, problem, refresh };
}

/** A code by email, so there is no password. A first sign-in creates the account. */
export function SignIn({ client, onDone }: { client: CloudClient; onDone: () => void }) {
  const [email, setEmail] = useState<string>();
  const [typed, setTyped] = useState('');
  const { busy, run, notices, setError } = useAction();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    void run(async () => {
      if (!email) {
        const address = field(form, 'email');
        await client.requestCode(address);
        setEmail(address);
      } else {
        await client.verifyCode(email, field(form, 'code'));
        onDone();
      }
    });
  };
  return (
    <>
      {notices}
      <form className="form" onSubmit={submit} key={email ? 'code' : 'email'}>
        {!email ? <label className="field">Email address<input name="email" type="email" required autoComplete="email" value={typed} onChange={(e) => setTyped(e.target.value)} /></label> : (
          <>
            <p>Enter the code emailed to {email}.</p>
            <label className="field">Code from the email<input name="code" required inputMode="numeric" autoComplete="one-time-code" /></label>
          </>
        )}
        <div className="actions">
          <button type="submit" className="btn btn--primary" disabled={busy}>{email ? 'Sign in' : 'Email me a code'}</button>
          {!email && <button type="button" className="btn btn--ghost" disabled={!typed.includes('@')} onClick={() => { setError(undefined); setEmail(typed.trim()); }}>I already have a code</button>}
          {email && <button type="button" className="btn btn--ghost" onClick={() => setEmail(undefined)}>Use another address</button>}
        </div>
      </form>
    </>
  );
}
