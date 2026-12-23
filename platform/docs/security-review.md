# Security review (V2.0)

Done by the author of the code, with automated tests. It is **not** an independent review or penetration test.

## Trust boundaries

| Boundary | Control |
|---|---|
| Browser → database | Row-level security on every table; clients can only read their organisations' rows. All writes are functions that check role, limit and rate, and write an audit entry. |
| Stripe → webhook | Signature verified on the raw body; live events refused; state re-read from Stripe; older events cannot undo newer ones. |
| Browser → billing and deletion functions | User token verified; role asked of the database; one allowed origin. |
| Cloud data → app | Validated like any imported file before use. |
| Model reply → project | Treated as untrusted data, rebuilt, validated, approved by a person. |

## Checked by tests

Cross-organisation reads and writes, anonymous access, direct table writes, internal functions, token hashes and Stripe ids, each role against the interface's rules, self-approval, stale saves, release immutability, plan limits, invitation reuse and wrong address, last-owner protection, deletion, webhook logic and signatures, key handling and endpoint rules for AI.

## Known limits

1. The database checks a saved project's size and that it is an object, not its full schema. An editor could store a broken one with their own API calls; others get a clear error and can restore from history.
2. Rate limits count successful calls only, and reads are not limited beyond Supabase's own. Invitation tokens are too long to guess.
3. The sign-in session is in browser storage, so a script injection would expose it. The site sends `frame-ancestors`, `object-src` and `base-uri` rules but no script policy yet.
4. AI and GitHub tokens are in page memory; browser extensions can read any page.
5. Deleting an organisation also deletes its audit log. Deleting a project deletes its releases.
6. Review names on the Health screen are typed by the person, not verified.
7. Refunds, disputes and fraud warnings are not handled (test mode only).

## Not yet verified

- Against a real Supabase project: sign-in email, the migration on hosted Postgres, realistic latency. The browser tests use a stand-in that runs the real SQL.
- The edge function entry files have never run (no Deno here). Their logic is tested; the wiring is not.
- Against a real Stripe sandbox, or a real AI provider.
- Load, backup restore, and an independent security assessment.

## Before opening it to others

Verify the items above, add a script Content-Security-Policy, set your own SMTP, and have someone else review the SQL.
