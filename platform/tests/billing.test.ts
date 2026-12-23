import { describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { handleEvent, requireTestKey, startBilling, type Account, type StripeApi, type StripeEvent, type StripeSubscription } from '../supabase/functions/_shared/billing.ts';

const prices = { team: 'price_team', business: 'price_business' };
const account: Account = { role: 'owner', customer: null, plan: 'free', status: 'active' };
const subscription = (price: string, status = 'active'): StripeSubscription => ({ id: 'sub_1', customer: 'cus_1', status, items: { data: [{ price: { id: price }, current_period_end: 1_800_000_000 }] } });
const fake = (sub = subscription('price_team')) => {
  const api = {
    customers: { create: vi.fn(async () => ({ id: 'cus_1' })) },
    checkout: { sessions: { create: vi.fn(async (_: object) => ({ url: 'https://checkout.stripe.test/x' })) } },
    billingPortal: { sessions: { create: vi.fn(async () => ({ url: 'https://portal.stripe.test/x' })) } },
    subscriptions: { retrieve: vi.fn(async () => sub) },
  };
  return api satisfies StripeApi;
};
const event = (type: string, object: Record<string, unknown>, livemode = false): StripeEvent => ({ type, livemode, data: { object } });

describe('billing', () => {
  it('refuses anything but a test key', () => {
    expect(requireTestKey('rk_test_x')).toBe('rk_test_x');
    for (const key of [undefined, 'sk_live_x', 'rk_live_x', 'pk_test_x']) expect(() => requireTestKey(key)).toThrow(/test mode/);
  });

  it('starts a checkout for an owner and never restricts payment methods', async () => {
    const stripe = fake();
    const link = vi.fn(async () => {});
    await startBilling(stripe, { org: 'o', plan: 'team', action: 'checkout', account, prices, siteUrl: 'https://x.test/app/' }, link);
    expect(link).toHaveBeenCalledWith('o', 'cus_1');
    expect(stripe.checkout.sessions.create.mock.calls[0]![0]).toMatchObject({ mode: 'subscription', line_items: [{ price: 'price_team', quantity: 1 }], success_url: 'https://x.test/app/#/cloud/o' });
    expect(stripe.checkout.sessions.create.mock.calls[0]![0]).not.toHaveProperty('payment_method_types');
  });

  it('refuses other roles and unknown plans, and sends subscribers to the portal', async () => {
    const run = (extra: Partial<Account>, plan = 'team') => startBilling(fake(), { org: 'o', plan, action: 'checkout', account: { ...account, ...extra }, prices, siteUrl: 'https://x.test' }, async () => {});
    await expect(run({ role: 'admin' })).rejects.toThrow(/owner/);
    await expect(run({}, 'free')).rejects.toThrow(/not available/);
    await expect(run({ plan: 'team', customer: 'cus_1' }, 'business')).resolves.toEqual({ url: 'https://portal.stripe.test/x' });
  });

  it('applies what Stripe says now, not what the event said', async () => {
    const apply = vi.fn(async (_: { plan: string; status: string }) => {});
    const store = { orgForCustomer: async () => 'o', apply };
    await handleEvent(fake(), event('customer.subscription.updated', { id: 'sub_1', status: 'canceled' }), store, prices);
    expect(apply.mock.lastCall![0]).toMatchObject({ plan: 'team', status: 'active' });
    await handleEvent(fake(subscription('price_team', 'canceled')), event('invoice.paid', { parent: { subscription_details: { subscription: 'sub_1' } } }), store, prices);
    expect(apply.mock.lastCall![0]).toMatchObject({ plan: 'free' });
    await handleEvent(fake(subscription('price_other')), event('checkout.session.completed', { subscription: 'sub_1' }), store, prices);
    expect(apply.mock.lastCall![0]).toMatchObject({ plan: 'free' });
  });

  it('ignores unrelated and unknown events and refuses live ones', async () => {
    const store = { orgForCustomer: async () => undefined, apply: vi.fn() };
    expect(await handleEvent(fake(), event('charge.succeeded', {}), store, prices)).toBe('ignored');
    expect(await handleEvent(fake(), event('customer.subscription.created', { id: 'sub_1' }), store, prices)).toBe('ignored');
    expect(store.apply).not.toHaveBeenCalled();
    await expect(handleEvent(fake(), event('invoice.paid', {}, true), store, prices)).rejects.toThrow(/Live/);
  });

  it('verifies signatures the way the webhook does', async () => {
    const stripe = new Stripe('sk_test_unused');
    const secret = 'whsec_test';
    const payload = JSON.stringify({ type: 'invoice.paid' });
    const header = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret });
    await expect(stripe.webhooks.constructEventAsync(payload, header, secret)).resolves.toMatchObject({ type: 'invoice.paid' });
    await expect(stripe.webhooks.constructEventAsync(`${payload} `, header, secret)).rejects.toThrow();
  });
});
