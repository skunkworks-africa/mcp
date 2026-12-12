# Dataverse readiness increment — 12 December 2026

Status: implemented and tested offline; not deployed. Existing Graph operations and OAuth settings are preserved.

The optional authenticated `GET /dashboard/api/tenant/{tenantId}/dataverse-readiness` performs a fixed `WhoAmI` read. It requires the existing validated OAuth identity, an unexpired tenant grant and a separate explicit probe-operator object-ID allowlist. It checks the expected organisation ID and returns no raw user, business-unit, customer data or tokens. A health probe cannot establish provider connectivity or write permission.

Configuration is server-only: `DATAVERSE_ENABLED=true`, `DATAVERSE_URL` (HTTPS environment origin), `DATAVERSE_TENANT_ID`, `DATAVERSE_ORGANIZATION_ID`, `DATAVERSE_CLIENT_ID`, `DATAVERSE_PROBE_OBJECT_IDS` (comma-separated designated operator OIDs), and the existing `AZURE_CLIENT_ID` for the runtime managed identity. Disabled by default. Missing or malformed configuration stops activation rather than using a fallback environment.

Use a dedicated consented application for Dataverse and managed-identity token exchange, with its Dataverse application user and least-privileged environment role. Graph consent does not establish Dataverse permission. No client secret is needed for this path. Do not reuse portal or CI identities. Reconcile the app registration directory with the resource tenant before changing federation.

Tests: `npm test`; `test/dataverse.test.ts` covers destination restrictions, absent configuration, authentication, tenant isolation, current grant removal, response projection and provider failure. These use injected providers, not live Microsoft credentials.

## Live endpoint observation

On 12 December 2026 the existing `skunkworks-365-mcp.greengrass-4f5c56b8.southafricanorth.azurecontainerapps.io` endpoint returned:

| Request | Observed result | Practical limit |
| --- | --- | --- |
| GET `/healthz` | 200; Graph configured | Process health only |
| GET `/.well-known/oauth-protected-resource` | 200; Entra authorization server and delegated scope advertised | Metadata only; no OAuth exchange tested |
| POST `/mcp` without bearer | 401; protected-resource metadata challenge | Unauthenticated rejection only |

The runtime's advertised authorization directory differed from the Azure directories inspected during the session. Ownership/subscription, revisions, ingress configuration, logs, authenticated Graph reads and OAuth/logout acceptance remain blocked pending an appropriate administrative session. No existing OAuth configuration was overwritten and no cloud infrastructure was created.

## Release and rollback

Reconcile the existing Container App resource ID, subscription, directory, current image digest, active revision and traffic first. Review an update against that exact resource; do not run a first-install template merely to add these settings. Validate a staging image and authenticated probe with the known staging organisation before production promotion. Production promotion requires explicit approval. Disable `DATAVERSE_ENABLED` and restore the prior approved image/revision and traffic on failure; never roll back by deleting data. Record the actual before/after revisions and acceptance evidence.

With an authenticated Azure CLI session, `python scripts/inspect-existing-runtime.py --resource-id <exact-existing-resource-id> --tenant-id <verified-directory-id>` checks the enabled subscription/directory, existing app/revisions/ingress, platform-auth metadata and bounded system-log severity counts. It performs read-only commands and avoids secret values/raw console output. A missing CLI returns Blocked. Its output is private operational evidence and must not be committed to the public repository. App-level JWT enforcement still requires authenticated protocol acceptance even if platform authentication is disabled.
