# Brelap sign-in

Email and password use Supabase Auth. Anyone with a Gmail address can sign up by email even when Google OAuth is disabled. Google and Apple browser sign-in are separate providers. The app reads the public provider flags when either entry screen opens.

## One-time provider setup

Both providers return the browser to `https://epnlgpakpkydkcfhjohl.supabase.co/auth/v1/callback`. Supabase sends the code to the app. Keep the registered mobile callback and password recovery URLs for both app schemes.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure branding and audience, then create a Web application client. Add the HTTPS callback as an authorized redirect URI. Add test users while the consent screen is in testing. Copy the web client ID and secret into the Google provider.
2. In [Apple Developer](https://developer.apple.com/account/resources/identifiers/list), enable Sign in with Apple on the primary App ID. Associate a Services ID with that App ID. Configure the domain `epnlgpakpkydkcfhjohl.supabase.co` and the HTTPS return URL above. Generate a Sign in with Apple key and keep its private .p8 file in secure storage. Follow the [Supabase Apple setup](https://supabase.com/docs/guides/auth/social-login/auth-apple) to generate a signed client secret using the Team ID, Key ID, Services ID and private key. Use the Services ID as the OAuth client ID. Renew the signed secret before expiry, at most six months after generation.
3. Enable and save each available provider in [Supabase](https://supabase.com/dashboard/project/epnlgpakpkydkcfhjohl/auth/providers). Keep all credentials out of source control, app builds, chat and logs.

The optional Brelap sign-in providers GitHub workflow configures missing providers from GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, APPLE_CLIENT_ID and APPLE_CLIENT_SECRET in repository secrets. It preserves already enabled providers. Rotate existing secrets directly in Supabase.

## Verification before release

Reopen the sign-in screen, confirm each configured button appears, and test fresh and returning accounts on Android and iOS. Check cancellation, masked Apple email, deep-link return, account profile creation and the authenticator challenge. Verify email codes and recovery separately. A provider enabled flag alone cannot establish that a real login completed.
