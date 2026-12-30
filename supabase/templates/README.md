# Fixora email kit

The six account emails are Supabase Auth templates. Confirmation and recovery use the code fields already in the Android app. Keep the template variables intact. Use the subjects in subjects.json.

## Hosted configuration

1. Verify a sender you control with your SMTP provider. Authenticate your domain with SPF and DKIM, set a DMARC policy and disable click tracking on account emails. Use a separate marketing stream.
2. Use Supabase Dashboard → Authentication → Emails → Templates and SMTP Settings. Alternatively run the script below on a trusted machine. It targets Fixora project epnlgpakpkydkcfhjohl. Back up current templates before replacing them.
3. With Node 20+, run `node scripts/configure-email.mjs` to validate. For templates only, set SUPABASE_ACCESS_TOKEN in a private shell and add --apply. For SMTP too, set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_ADMIN_EMAIL (verified From address) and run `node scripts/configure-email.mjs --smtp --apply`. Never put these values in Expo, Git or chat.
4. Check Auth → URL configuration for the app callback. Review Auth email rate limits and provider quotas. Test with a Gmail inbox you control. Verify registration, resend, expiry and password recovery. Confirm the From name and SPF/DKIM results in Gmail. No test email is sent by this script.

## Newsletter editions

Only send to opted-in subscribers. Map {{unsubscribe_url}} to the provider’s per-recipient unsubscribe link and {{company_address}} to your business address. Set {{repair_url}} or {{shop_url}} to a working HTTPS destination. Use the provider’s unsubscribe headers and suppression list. Never send unresolved placeholders. The PDF uses sample codes and inactive links.
