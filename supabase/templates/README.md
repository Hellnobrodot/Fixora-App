# Fixora email kit

The six account emails are Supabase Auth templates. Confirmation and recovery use the code fields already in the Android app. Keep the template variables intact. Use the subjects in subjects.json.

## Hosted configuration

1. For low-volume testing with no custom domain, create a dedicated Gmail inbox. Turn on Google 2-Step Verification and create an app password at https://myaccount.google.com/apppasswords if available. In Supabase SMTP settings use smtp.gmail.com, port 587 (STARTTLS), your full Gmail address for both username and sender, Fixora as sender name, and the app password. Never use your normal Gmail password. Gmail has sending limits. Send campaigns through a separate newsletter provider.
2. Use Supabase Dashboard → Authentication → Emails → Templates and SMTP Settings. Alternatively run the script below on a trusted machine. It targets Fixora project epnlgpakpkydkcfhjohl. Back up current templates before replacing them.
3. With Node 20+, run `node scripts/configure-email.mjs` to validate. For templates only, set SUPABASE_ACCESS_TOKEN in a private shell and add --apply. For SMTP too, set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_ADMIN_EMAIL (verified From address) and run `node scripts/configure-email.mjs --smtp --apply`. Never put these values in Expo, Git or chat.
4. Check Auth → URL configuration for the app callback. Review Auth email rate limits and provider quotas. Test with a Gmail inbox you control. Verify registration, resend, expiry and password recovery. Confirm the From name and SPF/DKIM results in Gmail. No test email is sent by this script.

## Newsletter editions

Only send to opted-in subscribers. Map {{unsubscribe_url}} to the provider’s per-recipient unsubscribe link and {{company_address}} to your business address. Set {{repair_url}} , {{shop_url}} or {{academy_url}} to a working HTTPS destination. Use the provider’s unsubscribe headers and suppression list. Never send unresolved placeholders. The PDF uses sample codes and inactive links.

Photography is served remotely from Pexels and Unsplash. Keep all links intact or move images to a public HTTPS host. Email clients may hide background photography. Test the confirmation link and code on separate signups since both use the same one-time verification.
