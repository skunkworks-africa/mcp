# Architecture

## Current implementation
- Node HTTP MCP resource server with a local mode and a managed HTTPS Azure Container Apps deployment.
- JWT resource validation using configured issuer, audience, delegated scope, assigned role and HTTPS JWKS.
- Server-side grants map verified principals to allowed tenant IDs and can restrict fixed read operations or expire a grant.
- Separate managed-identity Graph adapter performs bounded, projected reads for users, licence capacity and service health.
- Provider-unavailable responses are explicit; unsupported commercial and write adapters remain disabled.
- Request IDs, hashed-principal decision audit events, body limits and per-principal rate limits protect the remote edge.

## Cloud-by-design target and boundary
```
ChatGPT / compliant MCP clients
          │ HTTPS, OAuth 2.1 / protected resource metadata
          ▼
Authenticated MCP edge
          │ verified audience + tenant authorizations + rate limit + audit
          ▼
Tenant-scoped adapters
  ├── Microsoft Graph: users, licenses, directory/service inventory (approved read scope)
  ├── Partner Center: only eligible partner roles and API access
  └── Distributor and accounting APIs: subscriptions, charges, invoices
```

Trust boundaries: caller tenant selection is never authorization; the server resolves grants independently. Graph tokens cannot simply be reused as MCP bearer tokens. Consent, Graph application roles, GDAP roles and commercial partner rights are separate. Azure secrets and customer data stay outside this public GitHub repository. See [DATA-GOVERNANCE.md](docs/DATA-GOVERNANCE.md) for the operating contract.

Reference: [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization), [Microsoft Partner Center API access](https://learn.microsoft.com/en-us/partner-center/developer/get-started).
