# Fixora — Native Repair & Tech Marketplace

This is a **native mobile app**, not a web app. The starter uses Expo/React Native so UI is rendered with native iOS/Android primitives, with native navigation and Reanimated-ready motion.

## Product pillars
- Shop phones, accessories and parts
- Request repairs and compare verified repairers
- Verified vendor / repairer onboarding
- Paid tutorial marketplace
- Community feed with posts, comments, replies, likes, reposts and saves
- Profiles and business profiles
- Wallet / payout architecture
- Delivery-provider abstraction for future courier integrations

## Screens included in this first build
Home, Shop, Repair, Community, Learn, Profile.

## Run
Use Node 24 and run `npm ci`. Copy `.env.example` to `.env` and fill in the Supabase publishable key for the existing project. Keep service keys out of the app. Run `npx expo start`.

## Android test updates

The standalone build uses package `com.fixora.standalone` and runtime `fixora-android-4`. Version 4 adds native audio and crypto modules. Build a new APK and keep runtime 3 clients on their existing manifest. Test builds through version code 2 disabled remote updates. They require one replacement install. The standalone workflow generates a temporary signing key, so an APK produced by a later build cannot upgrade that install in place. Preserve a dedicated signing key before distributing a long-lived native release.

For compatible JavaScript and artwork changes, run **Fixora Android OTA** on main with the mobile publishable key. It tests and exports the app, then updates the separate `android-ota` branch. No APK or Expo access token is needed for that operation. The mobile publishable key is public. Never pass a management or service-role key. Only trusted maintainers should have write access to that branch and the update function. The HTTPS manifest and asset hashes rely on the integrity of the GitHub repo and Supabase project.

The current version opens while a compatible update downloads for the next cold launch. Deploy the dual-runtime fixora-updates function before publishing runtime 4 OTA updates. The previous version can run offline. Native library, permission and runtime changes require a new binary and a distinct runtime. Keep the Supabase endpoint and publishable key compatible with existing installs.

Run `node --env-file=.env scripts/verify-ota.mjs` to check the served manifest, runtime filtering, current-update response, and every referenced file. This downloads the entire release on the developer machine. For a rollback, publish the last good compatible source with a fresh update ID and creation time.

## Chat rollout

Apply the two 20261229 migrations in order. New clients encrypt message bodies and attachments using TweetNaCl secretbox with a fresh nonce per payload. A membership-checked Supabase function provides each conversation key. Server administrators can access those keys. This design does not provide end-to-end encryption, forward secrecy or key rotation. Message metadata remains visible, and decrypted media may temporarily exist in device cache.

Use updated clients on **both** sides. Older clients can display ciphertext and still send plaintext. The new client reads legacy history without converting it. Do not require encrypted writes until all supported clients have upgraded and a migration and recovery plan for existing history is in place.

Before a rollout, check the following on two phones with separate test accounts.

- Open the same conversation from the inbox and a profile. With a keyboard open, check multiline typing, the emoji panel, photo capture, voice recording, cancellation and playback.
- Send with the receiver offline, then open the receiver's inbox and finally the conversation. Check one thin tick, two thin ticks and two bold ticks. Backgrounding the recipient before delivery should leave the message unread.
- Test signed-out onboarding and switch accounts. Check cached profiles, saved posts and conversation previews for isolation. Check story replies and blocked contacts.
- Call buttons share external Jitsi invitations. Test cancellation and joining with the camera muted for audio calls.

## Checks and releases

- Run `npx tsc --noEmit` and `node --test scripts/*.test.mjs`.
- Run `node --env-file=.env scripts/check-supabase-connection.mjs` to test public REST reads.
- Run `npx expo export --platform android --platform ios` to check both bundles.
- On a signed-in device, scroll between videos, open a reel, swipe up and down, background and resume, and close it. Open your own and another profile, switch tabs and return to the feed. Check for a single active player and no audio after leaving.
- GitHub Actions releases are manual. The original EAS APK job needs `EXPO_TOKEN` in GitHub and the two Expo public variables from `.env.example` in the EAS build environment. The original EAS preview OTA job needs those three values as GitHub Actions secrets. The username-auth deployment also needs `SUPABASE_ACCESS_TOKEN`. Pushing source alone does not update installed apps.

## Email verification codes

Signup and password recovery use Supabase Auth email one-time codes. In the Supabase
Dashboard, update the **Confirm signup** and **Reset password** email templates to
display `{{ .Token }}` (the one-time code) instead of a confirmation URL. The app
verifies signup codes with the `signup` OTP type and reset codes with the `recovery`
OTP type. If the templates still render `{{ .ConfirmationURL }}`, Supabase will keep
sending links even though the app expects a code.

For native builds:
npx expo run:android
npx expo run:ios

Next engineering layer:
Supabase Auth + Postgres + Storage + Realtime, payments/payouts, verification workflow, messaging, orders, tutorial purchases/progress, push notifications, and courier integrations.
