# Disposable Microsoft cloud lab contract

These assets define the Academy lab boundary; they do not create a subscription or tenant by themselves.

## Azure lab subscription

- Use a dedicated training subscription under an approved billing owner, never a customer or production subscription.
- Apply a hard budget, permitted regions, deny policies for costly resource families, a maximum lifetime tag and automated teardown before inviting learners.
- Run `az deployment sub what-if` before deployment. A human owner must approve the quoted maximum cost and exact subscription before `create` is allowed.
- Give each cohort a short-lived resource group and least-privilege lab identity. Remove both at exercise completion.

## Synthetic Microsoft 365 tenant

- Use only generated identities and data from `microsoft-365/synthetic-tenant.json`.
- Do not copy customer names, domains, messages, documents, tokens or tenant identifiers into the lab.
- Grant expiry and consent expiry must not exceed the cohort end date. Revoke all grants during teardown.

Live provisioning remains blocked until the billing owner, maximum spend, Azure subscription and Microsoft 365 developer/test tenant are explicitly approved.
