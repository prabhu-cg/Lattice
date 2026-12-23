# Cloud workspaces: setup and deployment

Optional. Without it the app is exactly the local product: no account, no network, no limits.

Everything below is done by you, in your own accounts. Keep secrets out of chat, the repository and the app's environment.

## 1. Database (Supabase)

1. Create a project at supabase.com. Its address looks like `https://<ref>.supabase.co`.
2. Apply `supabase/migrations/20261223000000_cloud.sql`: either paste it into the SQL editor, or with the Supabase CLI run `supabase link --project-ref <ref>` then `supabase db push` from `platform/`.
3. Set up custom SMTP (Authentication → Emails → SMTP settings). Supabase's built-in sender only mails your project's team members, allows about 2 messages an hour, and on new free projects does not let you edit templates.
4. In **both** the *Confirm sign up* and *Magic Link* templates, replace the link with the code, for example `Your code is {{ .Token }}`. New people get the first, returning people the second.
5. Authentication → URL configuration: set the site URL to your app's address.

## 2. App

Set these where the app is built (locally `platform/.env`; on Vercel, project environment variables), then rebuild:

```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable or anon key>
```

The anon key is public by design; access rules in the database protect the data. The app refuses to start the cloud with a secret or `service_role` key, but by then it would already be published, so never put one there.

## 3. Account deletion and billing (edge functions)

```
supabase functions deploy billing delete-account
supabase functions deploy stripe-webhook --no-verify-jwt
supabase secrets set --env-file supabase/functions/.env   # your filled copy of .env.example; do not commit it
```

`SITE_URL` is the app's full address. `delete-account` works without Stripe.

## 4. Billing (Stripe, test mode only)

1. Use a Stripe [sandbox](https://docs.stripe.com/sandboxes).
2. Create one **product per plan** (Team, Business), each with a recurring price. Prices are your decision; none are set here.
3. Create a [restricted key](https://docs.stripe.com/keys#limit-access) with write access to Customers, Checkout Sessions and the customer portal, and read access to Subscriptions.
4. Add a webhook to `https://<ref>.supabase.co/functions/v1/stripe-webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `.updated`, `.deleted`, `invoice.paid` and `invoice.payment_failed`. Copy its signing secret.
5. Enable the customer portal, including cancellation and switching between the two products.

Live keys and live events are refused by the code.

### Before charging real money

- Vercel's Hobby plan does not allow commercial use.
- Handle refunds, disputes and early fraud warnings (`charge.refunded`, `charge.dispute.created`, `radar.early_fraud_warning.created`). This is not built.
- Decide on tax. [Stripe Tax](https://docs.stripe.com/billing/taxes/collect-taxes) collects nothing until you have a registration.
- Publish terms, a privacy notice and a refund policy.
- Remove the test-mode guard deliberately, after review.

## 5. Check it works

Sign in with two email addresses. Open a project, choose Share and name a team, invite the second address, edit on both sides and sync. Then subscribe with a [test card](https://docs.stripe.com/testing) and confirm the plan changes.
