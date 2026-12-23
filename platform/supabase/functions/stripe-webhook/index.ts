import Stripe from 'npm:stripe@23';
import { handleEvent, Refused, type StripeApi, type StripeEvent } from '../_shared/billing.ts';
import { prices, service, stripeClient } from '../_shared/clients.ts';
import { env, handler } from '../_shared/http.ts';

Deno.serve(handler(async (request) => {
  const secret = env('STRIPE_WEBHOOK_SECRET');
  if (!secret) throw new Refused(500, 'The webhook secret is not set.');
  const stripe = stripeClient();
  // The raw body is what was signed.
  const body = await request.text();
  let event: StripeEvent;
  try {
    event = (await stripe.webhooks.constructEventAsync(body, request.headers.get('stripe-signature') ?? '', secret, undefined, Stripe.createSubtleCryptoProvider())) as unknown as StripeEvent;
  } catch {
    throw new Refused(400, 'The signature does not match.');
  }
  const admin = service();
  const result = await handleEvent(stripe as unknown as StripeApi, event, {
    orgForCustomer: async (customer) => (await admin.from('subscriptions').select('org_id').eq('stripe_customer_id', customer).maybeSingle()).data?.org_id,
    apply: async (u) => {
      const { error } = await admin.rpc('apply_subscription', { org: u.org, plan: u.plan, new_status: u.status, customer: u.customer, subscription: u.subscription, period_end: u.periodEnd, event_at: u.at });
      // Failing makes Stripe send the event again.
      if (error) throw new Error(error.message);
    },
  }, prices());
  return { received: true, result };
}));
