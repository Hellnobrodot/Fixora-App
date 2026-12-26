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

## Checks and releases

- Run `npx tsc --noEmit` and `node --test scripts/playback.test.mjs`.
- Run `node --env-file=.env scripts/check-supabase-connection.mjs` to test public REST reads.
- Run `npx expo export --platform android --platform ios` to check both bundles.
- On a signed-in device, scroll between videos, open a reel, swipe up and down, background and resume, and close it. Open your own and another profile, switch tabs and return to the feed. Check for a single active player and no audio after leaving.
- GitHub Actions releases are manual. The APK job needs `EXPO_TOKEN` in GitHub and the two Expo public variables from `.env.example` in the EAS build environment. The OTA job needs those three values as GitHub Actions secrets. The username-auth deployment also needs `SUPABASE_ACCESS_TOKEN`. Pushing source alone does not update installed apps.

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
