# Brelap membership billing

The standalone Android build uses com.fixora.standalone. The production Android
and iOS apps use com.fixora.app. Configure the matching store app in RevenueCat.
A sideloaded test APK alone does not establish Google Play billing eligibility.
Use a Play testing track and licensed testers for purchase validation.

1. Set up subscriptions in the store, import them into RevenueCat and create
   entitlements named `brelap_plus`, `brelap_premium` and `brelap_super`.
   Attach each store product to exactly its corresponding entitlement.
2. In the current offering, use custom package identifiers
   `brelap_<tier>_<period>`, with lowercase tier plus, premium or super and
   period weekly, monthly or yearly. Each package needs a matching store product.
3. Set Supabase Edge Function secrets `REVENUECAT_WEBHOOK_TOKEN` (a fresh
   random secret) and `REVENUECAT_SERVER_KEY` (a server API key permitted to read
   RevenueCat v1 subscriber status). Never put these in the mobile app.
   Set the RevenueCat webhook URL to
   https://epnlgpakpkydkcfhjohl.supabase.co/functions/v1/brelap-store
   and authorization header to `Bearer <REVENUECAT_WEBHOOK_TOKEN>`.
   Include renewals, transfers, cancellations, refunds and expirations.
   A test event should return HTTP 204. Sandbox purchases never grant production benefits.
4. Only after webhook validation set `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`
   in the Android release and OTA build environments and
   `EXPO_PUBLIC_REVENUECAT_IOS_KEY` in the iOS environment. These are public
   app SDK keys. Rebuild or publish a matching bundle for a client with the SDK.
   Sign in before opening Membership. Use the Supabase user UUID as the app
   user ID. Validate purchase, cancellation and restore on the store test track.

The server reads subscriber status from RevenueCat, rejects stale snapshots
and applies the highest active production tier to the existing blue badge and
priority rules. Store checkout and physical-goods checkout are independent.
