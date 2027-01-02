# Android standalone releases

Increment versionCode in scripts/standalone.cjs. Run standalone.yml on main and use its successful run ID as input to sign-android.yml from the repository owner account. The intermediate build artifact is for CI only. Distribute only the Brelap artifact from sign-android.yml after running verify-apk.yml on the signed run ID.

The signing job uses GitHub OIDC and the dedicated encrypted Supabase Vault entry brelap_standalone_signing_v1. Preserve the Vault entry. The signing job checks the certificate fingerprint before uploading. Never ship a disposable test certificate as an upgrade. Version 7 used a temporary key and requires a one-time clean install for migration to the stable standalone signer. Production store signing is independent.
