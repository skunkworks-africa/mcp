# Data governance contract

This service is designed as a read-only, tenant-scoped control plane. It separates the identity that calls the MCP resource from the managed identity that reads Microsoft Graph, and it treats tenant consent as a prerequisite rather than an authorization shortcut.

## Data classes and boundaries

| Class | Current use | Boundary |
| --- | --- | --- |
| Identity metadata | Projected user IDs, display names and account state | Returned only through an approved caller grant and bounded page size |
| Licence capacity | Subscribed SKU names and consumed/available counts | Capacity only; never prices, invoices or contracts |
| Service health | Microsoft 365 service and incident state | Read-only operational status |
| Commercial data | Billing, invoices, distributor or Partner Center records | Unavailable until a separate connector, contract and review exist |
| Credentials and tokens | Runtime authentication material | Secret manager / Azure identity only; never source, logs or dashboard payloads |

The two customer tenants remain separate data domains. A caller selecting a tenant is not thereby authorized for it; the server resolves the caller's active grant independently.

## Grant lifecycle

Every grant is keyed by the verified MCP issuer and stable caller object ID. A grant contains explicit tenant IDs, optional fixed read-operation names, and optional expiry. Suspended or expired grants are denied before any provider call. Legacy grants without an operation list retain the existing read-only operation set so the rollout is backward compatible; new grants should always include the smallest required operation list and an expiry or documented review owner.

The Graph credential allowlist is the union of consented tenants needed by active grants. It is not a substitute for the per-caller grant. Changes are made through the private deployment secret, validated at deploy time, and take effect on a new revision.

## Audit and retention

The HTTP layer emits a request ID and a decision event for authentication, authorization, rate, capacity and provider outcomes. Events contain only a hashed principal, request metadata, operation/tool name and outcome; raw bearer tokens, arguments and provider results are excluded. Azure Container Apps logs are retained according to the deployed workspace policy. Operators must restrict log access, alert on repeated denials and rotate or revoke access through the registry and Entra consent process.

## Usability contract

The dashboard must distinguish loading, provider unavailable, empty result and failed request states. A refresh aborts stale requests, shows the provider fetch time, and preserves tenant selection only after the authorization list is loaded. Sign-out clears rendered data. These states are usability safeguards: an empty list is not evidence that a provider is healthy or that a tenant has no records.

## Cloud-by-design controls

- Azure Container Apps runs the unprivileged Node process with bounded CPU/memory, a single replica and scale-to-zero behavior.
- A user-assigned managed identity obtains Graph tokens through workload identity federation; no Graph client secret is baked into the image.
- CI publishes an immutable image digest; deployment is a manually approved production-environment job.
- The public repository contains templates and code only. Tenant-specific grants, IDs and credentials stay in private deployment configuration.
- Unsupported connectors and writes fail closed with `connector_unavailable`; adding a new data class requires a new adapter, permission review, tests and a deployment decision.
