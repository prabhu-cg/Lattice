import { describe, expect, it } from 'vitest';
import { interests, mailtoHref, roles, validate, type EarlyAccess } from '../src/lib/form';

const valid: EarlyAccess = { name: 'Sam Rivera', email: 'sam@example.com', role: roles[0]!, organisation: '', interest: interests[0]!, message: '', consent: true };

describe('early access validation', () => {
  it('accepts a complete request with the optional fields empty', () => {
    expect(validate(valid)).toEqual({});
  });
  it('requires name, email, role, interest and consent', () => {
    const errors = validate({ ...valid, name: ' ', email: '', role: '', interest: '', consent: false });
    expect(Object.keys(errors).sort()).toEqual(['consent', 'email', 'interest', 'name', 'role']);
  });
  it.each(['sam', 'sam@', 'sam@example', 'a b@example.com'])('rejects the address %s', (email) => {
    expect(validate({ ...valid, email }).email).toBeTruthy();
  });
  it('rejects values that are not offered and text that is too long', () => {
    expect(validate({ ...valid, role: 'Root' }).role).toBeTruthy();
    expect(validate({ ...valid, message: 'x'.repeat(1001) }).message).toBeTruthy();
  });
  it('builds an encoded mailto draft that cannot add headers', () => {
    const url = mailtoHref('team@example.com', { ...valid, name: 'A&bcc=x@example.com' });
    expect(url.startsWith('mailto:team@example.com?subject=')).toBe(true);
    expect(url).not.toContain('&bcc=');
  });
});
