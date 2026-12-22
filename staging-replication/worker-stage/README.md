# Zad replica integration rehearsal
**Non-production.** This isolated worker has no existing application database, push, account, or attendance binding. It runs only fixed synthetic fixtures from the operator's authorized POST requests. A fresh SQLite Durable Object uses the actual room and chat table layouts, transactions, immutable outbox and durable replica cursors. Meet/chat pairs are the existing four new staging projects; this code does not change any Firebase rules or actual app. The primary's outage is injected into the staging client's transport only. No actual service is stopped. All previous real smoke tests succeeded, but this integrated Worker still requires a live deployment to be verified. The unit test runs the exact handler and source with a Node 24 SQLite storage shim, not the real Cloudflare runtime.

The short-lived Worker is intended for the existing free Cloudflare account, with unique name and SQLite class; no paid features or billing changes. The script takes a pinned git commit, downloads and checksums code, obtains Google access tokens using existing time-limited service account delegation, stores them only in temporary Worker secrets, runs five ordered, replay-safe cases (including unauthorized denial), and deletes the unique temporary Worker. It does not generate service-account keys. Authentication is required; the Worker expires after 10 minutes. Test-only event documents remain in the staging projects because the staging IAM only permits create/get. They contain no personal records. Do not expand permissions for cleanup without reviewing it.

Run locally: `node --test staging-replication/worker-stage/stage.test.mjs`.
Run against four independent official Firestore emulators using the adjacent rehearsal script if available.

The production integration is blocked pending a separate release review covering current user authorization, encryption and permanent deletion/retention, quota budgeting, persistent server authentication, migration safety, and reconciliation. The replica cannot authorize a write or issue an attendance, charge, or notification. When the authoritative source is unavailable, the model fails closed; this is verified read failover, not safe active-active writes or a media relay.

Cloudflare edge routing can transiently return HTTP 404/1042 after deployment. The runner now waits for propagation, authenticates an internal SQLite Durable Object probe before creating fixtures, checks the exact denial JSON (not merely the status), and retries only limited transient route/network/busy failures. The DO is addressed through its binding with an internal URL. All requests remain replay-safe. No extra Cloudflare scope or container product is required.

Live probe passed on the real Durable Object, but the first replica request
returned a transport error. Cloudflare's Fetch API documentation states that
reject-on-redirect mode required a compatibility flag before 2026-12-22; the
stage uses 2026-01-01. Use supported manual redirect mode and explicitly reject
3xx (never forward the bearer token to a redirect destination). Expose only
allowlisted target, phase and failure category. Retry temporary transport
failures up to three times. The real stage still needs to be run again; the
diagnosed compatibility mismatch is not yet confirmed as the sole live cause.
