# Operating the cloud

## Backup and recovery

- Check what backups your Supabase plan includes; do not assume the free plan has any. Schedule your own dump either way, and keep it encrypted: `supabase db dump --data-only -f backup.sql` (and `supabase db dump -f schema.sql`).
- **Test a restore** into a scratch project before you rely on it. This has not been done for you.
- Smaller accidents: restore an earlier revision from a project's History; releases cannot be edited; owners and admins can export the whole organisation as JSON.
- Every member who opened a project also has a local copy.

A deleted project or organisation can only come back from a database backup.

## Watching it

- Edge function logs (Supabase dashboard) and Stripe webhook delivery failures. Stripe retries failed events.
- The `audit_log` table records organisation, member, project, review, release and billing actions.
- Database size: each save stores a full copy, up to 5 MB, 200 per project.

## Rate limits (per user, per minute)

Saves 120, comments 30, project creation 20, invitations 20, review requests and publishing 10, invitation acceptance 10, exports 3, new organisations 3. Sign-in limits are set in Supabase. Change the numbers in a new migration.

## If a key leaks

Rotate it: Supabase API keys and JWT secret, the Stripe restricted key, the webhook secret. A user's AI or GitHub token is theirs to revoke.

## Upgrades

Add a new file in `supabase/migrations/`; never edit one that has been applied. `npm test` runs all migrations in a real Postgres (PGlite) and attacks the access rules.
