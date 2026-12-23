/** Deletes the caller's cloud data and then their sign-in. */
import { Refused } from '../_shared/billing.ts';
import { caller, service } from '../_shared/clients.ts';
import { handler } from '../_shared/http.ts';

const reasons: Record<string, string> = {
  last_owner: 'You are the only owner of an organisation with other people in it. Make someone else an owner first.',
  cancel_subscription_first: 'Cancel your paid plan first.',
};

Deno.serve(handler(async (request) => {
  const { client, user } = await caller(request);
  const left = await client.rpc('leave_everything');
  if (left.error) throw new Refused(409, reasons[left.error.message] ?? 'Your account could not be deleted.');
  const { error } = await service().auth.admin.deleteUser(user.id);
  if (error) throw new Error(error.message);
  return { deleted: true };
}));
