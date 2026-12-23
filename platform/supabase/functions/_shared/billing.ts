/**
 * Billing rules, kept free of Deno and of any particular library so they can be
 * tested. Test mode only: a live key or a live event is refused.
 */
export const PAID_PLANS = ['team', 'business'] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];
export type Prices = Record<PaidPlan, string | undefined>;

export class Refused extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function requireTestKey(key: string | undefined): string {
  if (!key || !/^(rk|sk)_test_/.test(key)) throw new Refused(500, 'Billing is configured for Stripe test mode only. Set a restricted test key (rk_test_…).');
  return key;
}

/** The parts of the Stripe client that are used. */
export interface StripeApi {
  customers: { create(params: object, options?: object): Promise<{ id: string }> };
  checkout: { sessions: { create(params: object): Promise<{ url: string | null }> } };
  billingPortal: { sessions: { create(params: object): Promise<{ url: string }> } };
  subscriptions: { retrieve(id: string): Promise<StripeSubscription> };
}

export interface StripeSubscription {
  id: string;
  customer: string | { id: string };
  status: string;
  items: { data: { price: { id: string }; current_period_end?: number }[] };
}

export interface Account {
  /** The caller's role in the organisation, as the database reports it for their token. */
  role: string | null;
  customer: string | null;
  plan: string;
  status: string;
}

const active = (status: string) => ['active', 'trialing', 'past_due'].includes(status);

export async function startBilling(
  stripe: StripeApi,
  input: { org: string; plan?: string; action: 'checkout' | 'portal'; account: Account; prices: Prices; siteUrl: string; email?: string },
  linkCustomer: (org: string, customer: string) => Promise<void>,
): Promise<{ url: string }> {
  const { org, account, siteUrl } = input;
  if (account.role !== 'owner') throw new Refused(403, 'Only an owner can manage billing.');
  const back = `${siteUrl.replace(/\/$/, '')}/#/cloud/${org}`;
  const portal = async (customer: string) => ({ url: (await stripe.billingPortal.sessions.create({ customer, return_url: back })).url });
  // Changing or cancelling an existing subscription happens in Stripe's portal, never by a second checkout.
  const subscribed = account.plan !== 'free' && active(account.status);
  if (input.action === 'portal' || subscribed) {
    if (!account.customer) throw new Refused(400, 'There is nothing to manage yet.');
    return portal(account.customer);
  }
  const plan = PAID_PLANS.find((p) => p === input.plan);
  const price = plan && input.prices[plan];
  if (!price) throw new Refused(400, 'That plan is not available.');
  let customer = account.customer;
  if (!customer) {
    customer = (await stripe.customers.create({ ...(input.email && { email: input.email }), metadata: { org_id: org } }, { idempotencyKey: `lattice-customer-${org}` })).id;
    await linkCustomer(org, customer);
  }
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer,
    client_reference_id: org,
    line_items: [{ price, quantity: 1 }],
    success_url: back,
    cancel_url: back,
    integration_identifier: 'lattice_plans_qkzvmtra',
  });
  if (!session.url) throw new Refused(502, 'Stripe did not return a checkout page.');
  return { url: session.url };
}

export interface StripeEvent {
  type: string;
  livemode: boolean;
  data: { object: Record<string, unknown> };
}

export interface BillingStore {
  orgForCustomer(customer: string): Promise<string | undefined>;
  apply(update: { org: string; plan: string; status: string; customer: string; subscription: string; periodEnd: string | null; at: string }): Promise<void>;
}

const idOf = (value: unknown): string | undefined => (typeof value === 'string' ? value : typeof (value as { id?: unknown })?.id === 'string' ? (value as { id: string }).id : undefined);

/** Which subscription an event is about, if it is one we act on. */
export function subscriptionOf(event: StripeEvent): string | undefined {
  const object = event.data.object;
  if (event.type.startsWith('customer.subscription.')) return idOf(object);
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') return idOf(object.subscription);
  if (event.type === 'invoice.paid' || event.type === 'invoice.payment_failed') {
    const parent = object.parent as { subscription_details?: { subscription?: unknown } } | undefined;
    return idOf(parent?.subscription_details?.subscription ?? object.subscription);
  }
  return undefined;
}

/**
 * The event only says something changed. The current subscription is read from
 * Stripe and applied, so late, repeated or reordered events cannot leave it wrong.
 */
export async function handleEvent(stripe: StripeApi, event: StripeEvent, store: BillingStore, prices: Prices, now = () => new Date().toISOString()): Promise<'applied' | 'ignored'> {
  if (event.livemode) throw new Refused(400, 'Live events are not accepted.');
  const id = subscriptionOf(event);
  if (!id) return 'ignored';
  const at = now();
  const subscription = await stripe.subscriptions.retrieve(id);
  const customer = idOf(subscription.customer)!;
  const org = await store.orgForCustomer(customer);
  if (!org) return 'ignored';
  const price = subscription.items.data[0]?.price.id;
  const plan = PAID_PLANS.find((p) => prices[p] === price);
  // An unknown price grants nothing.
  const end = subscription.items.data[0]?.current_period_end;
  await store.apply({ org, plan: plan && active(subscription.status) ? plan : 'free', status: subscription.status, customer, subscription: subscription.id, periodEnd: end ? new Date(end * 1000).toISOString() : null, at });
  return 'applied';
}
