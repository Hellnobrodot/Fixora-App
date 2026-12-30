# Brelap 1.0.4 testing

Keep runtime 5 clients on their existing bundles. Install the atomic checkout migration in staging before testing the new native build. Deploy the updates function for runtime 6 before publishing OTA updates. Check upgrade with offline drafts, logout, account switches and restart on both platforms. Web session storage is unchanged.

After all supported builds use the RPC, apply scripts/checkout-cutover.sql to retire direct writes. Earlier builds need those grants. Check buyer, seller, anonymous and restricted accounts, including offer and auction checkout. Stock is checked at checkout and debited at payment. Pending orders do not reserve inventory. Monitor paid charges requiring stock reconciliation.

Run scripts/checkout-lab.cjs with Node, pg 8 and the absolute socket directory of a fresh disposable local PostgreSQL cluster. Use initdb with a private directory and the current OS user, then postgres with an empty listen_addresses setting and its socket directory equal to PGDATA. The script creates fixtures in postgres and requires a fresh cluster each run.

One local burst per size, 24 pooled database connections, one line per buyer, same product, synthetic identities and reduced schema. Round-trip milliseconds include pool waiting.

| Buyers | Median | p95 | Maximum |
|---:|---:|---:|---:|
|100|184|217|221|
|500|236|364|367|
|1000|289|487|518|

The lab excludes network, app rendering, Supabase gateway, production policies, downstream triggers and Paystack. Run the complete flow against isolated staging before estimating capacity. Verify a Paystack test charge, webhook replay and refund with test credentials. Compare provider records with local entries. The edge handler only processes charge.success. A synthetic refund entry tests balance arithmetic alone. Seller credits are distinct from bank transfers.

Set EXPO_PUBLIC_SENTRY_DSN for the test build. Verify symbolication, crash, hang and startup reporting on a test device and review provider-side scrubbing before release. Missing DSN disables reporting.

With USB debugging authorized on a dedicated phone, run scripts/profile-android.sh for standalone or supply com.fixora.app. Compare the previous build and this build under the same network, brightness, charge state and scripted usage. Use wireless ADB while unplugged for battery measurements. Compare TotalTime, PSS, per-UID bytes and charge counter changes. Device counters can lag and some vendors omit them. Keep raw reports local.
