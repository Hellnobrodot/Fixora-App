# Brelap release gate

## Reviewer testing

Use dedicated confirmed customer, vendor and repairer accounts containing synthetic listings and test documents only. Give reviewers credentials through App Store Connect App Review Information and Google Play Console App access. Never use owner access or publish credentials. Verify sign-in on a clean phone, help, profile blocking and reporting, post and transaction reports, existing course access and Settings → Delete account. Test withdrawal before processing. Supply a working support contact and a public account-deletion page for Google Play. Keep production and test data separate.

## Data disclosures to reconcile before submission

Review Apple App Privacy, iOS privacy manifests and Google Data safety against the final native build, permissions and SDK settings. Publish an accessible privacy policy identifying the operator, support contact, processors, purposes, consent choices, actual retention periods and deletion exceptions. Include account and device IDs, email, phone and profile data, address, precise or approximate location, uploaded photos, videos, audio, identity documents, chat delivery metadata, public content, order history, repair requests, mobile money number, purchase references, social actions, reports, push tokens and diagnostics. Check recording, background location, tracking and ad declarations against actual use. Confirm how the Repair Guide provider retains prompts. Never use private messages for training without a separate informed choice and technical review.

## Deletion and safety

The manual target of 30 days requires staffing and legal review. Verify the requester, confirm pending orders and legal holds, remove personal storage objects and shared media as applicable, purge or anonymize associated rows and remove Auth access. Review foreign keys for best offers, payment references and settlements before deletion. A support reply alone does not delete anything. Check backups, notification tokens and third-party processors. Test end to end before submission. Review abuse reports daily, give reasons and offer appeals. Review existing listings and reject security bypass services. Private documents should only be opened on trusted devices.

## Paystack

Use a separate Supabase staging project with the same migrations and edge handler. In Supabase Edge Functions → Secrets set PAYSTACK_SECRET_KEY to a Paystack **test** secret. Leave FIXORA_PAYSTACK_LIVE unset. Never put secrets in Expo, GitHub files or chat. Set the matching Paystack test webhook to https://PROJECT_REF.supabase.co/functions/v1/fixora-paystack. Use a confirmed buyer with address and payment method. Confirm the config endpoint reports enabled and testing. Test successful, declined, cancelled and repeated checkouts. Confirm a sandbox payment does not release real stock, payouts or access.

Current scope is physical orders. Keep digital purchases off until StoreKit and Play Billing products, server receipt checks, restoration, renewal and revocation handling are tested. No paid badge may be issued without verified entitlement. No live collected-fee claims. At GHS 100, planned fee is GHS 7.50 and seller net is GHS 92.50 before processor costs. Staged release is GHS 64.75 and GHS 27.75. Confirm processing-fee responsibility, taxes, chargebacks and seller terms. Obtain Paystack approval for the marketplace and delayed disbursement model. A split at checkout does not provide escrow. Require verified recipients, signed event reconciliation, dispute holds, refund reversals and idempotent transfer confirmations before live release.
