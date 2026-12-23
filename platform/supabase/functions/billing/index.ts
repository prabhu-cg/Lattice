import { startBilling, Refused, type StripeApi } from '../_shared/billing.ts';
import { caller, prices, service, stripeClient } from '../_shared/clients.ts';
import { env, handler } from '../_shared/http.ts';

Deno.serve(handler(async (request) => {
  const { client, user } = await caller(request);
  const body = await request.json().catch(() => ({}));
  const org = String(body.org ?? '');
  if (!/^[0-9a-f-]{36}$/.test(org)) throw new Refused(400, 'Which organisation?');
  const siteUrl = env('SITE_URL');
  if (!siteUrl) throw new Refused(500, 'SITE_URL is not set.');

  // Asked as the caller: the database decides what their role is.
  const role = (await client.rpc('role_of', { org })).data as string | null;
  if (role !== 'owner') throw new Refused(403, 'Only an owner can manage billing.');
  const admin = service();
  const row = (await admin.from('subscriptions').select('plan_id, status, stripe_customer_id').eq('org_id', org).single()).data;

  return startBilling(
    stripeClient() as unknown as StripeApi,
    { org, plan: body.plan, action: body.action === 'portal' ? 'portal' : 'checkout', account: { role, customer: row?.stripe_customer_id ?? null, plan: row?.plan_id ?? 'free', status: row?.status ?? 'active' }, prices: prices(), siteUrl, ...(user.email && { email: user.email }) },
    async (id, customer) => {
      const { error } = await admin.rpc('link_customer', { org: id, customer });
      if (error) throw new Error(error.message);
    },
  );
}));
