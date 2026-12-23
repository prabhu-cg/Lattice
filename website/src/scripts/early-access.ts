import { mailtoHref, validate, type EarlyAccess } from '../lib/form';

// There is no form when requests go to the issue tracker.
const form = document.querySelector<HTMLFormElement>('#early-access') ?? document.createElement('form');
const status = document.querySelector<HTMLElement>('#form-status')!;
const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const fields = ['name', 'email', 'role', 'organisation', 'interest', 'message', 'consent'] as const;
let busy = false;
let tried = false;

const read = (): EarlyAccess => {
  const d = new FormData(form);
  const text = (k: string) => String(d.get(k) ?? '');
  return { name: text('name'), email: text('email'), role: text('role'), organisation: text('organisation'), interest: text('interest'), message: text('message'), consent: d.has('consent') };
};

const showErrors = () => {
  const errors = validate(read());
  for (const key of fields) {
    const input = form.querySelector<HTMLElement>(`#${key}`)!;
    input.setAttribute('aria-invalid', String(Boolean(errors[key])));
    form.querySelector(`#${key}-error`)!.textContent = errors[key] ?? '';
  }
  return errors;
};

const say = (kind: 'success' | 'error' | 'info', message: string) => {
  status.className = `notice notice--${kind}`;
  status.textContent = message;
  status.hidden = false;
  status.focus();
};

const setBusy = (on: boolean) => {
  busy = on;
  button.disabled = on;
  form.setAttribute('aria-busy', String(on));
  if (on) button.innerHTML = '<span class="spin" aria-hidden="true"></span> Sending';
  else button.textContent = button.dataset.label!;
};

form.addEventListener('input', () => tried && showErrors());

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const { mode, endpoint, email } = form.dataset;
  if (busy || mode === 'closed') return;
  tried = true;
  status.hidden = true;
  const errors = showErrors();
  const first = fields.find((f) => errors[f]);
  if (first) { form.querySelector<HTMLElement>(`#${first}`)!.focus(); return; }

  // Honeypot: only automated senders fill this. Send nothing, and do not claim success.
  if (new FormData(form).get('website')) { say('error', 'This request could not be sent. Reload the page and try again.'); return; }

  const data = read();
  if (mode === 'email') {
    window.location.href = mailtoHref(email!, data);
    say('info', `Your email app should open with a draft to ${email}. Nothing has been sent until you send it. If no draft appears, write to that address yourself.`);
    return;
  }

  setBusy(true);
  try {
    const response = await fetch(endpoint!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(String(response.status));
    form.reset();
    tried = false;
    say('success', 'Thank you. Your request was received.');
  } catch {
    say('error', `Your request was not sent. Check your connection and try again${email ? `, or email ${email}` : ''}.`);
  } finally {
    setBusy(false);
  }
});
