import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@23';
import { Refused, requireTestKey, type Prices } from './billing.ts';
import { env } from './http.ts';

/** Acts as the signed-in caller, so row-level security applies. */
export async function caller(request: Request) {
  const authorization = request.headers.get('authorization') ?? '';
  const client = createClient(env('SUPABASE_URL')!, env('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data } = await client.auth.getUser(authorization.replace(/^Bearer /i, ''));
  if (!data.user) throw new Refused(401, 'Sign in first.');
  return { client, user: data.user };
}

/** Bypasses row-level security. Only for what no user may do themselves. */
export const service = () => createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

export const stripeClient = () => new Stripe(requireTestKey(env('STRIPE_SECRET_KEY')));
export const prices = (): Prices => ({ team: env('STRIPE_PRICE_TEAM'), business: env('STRIPE_PRICE_BUSINESS') });
