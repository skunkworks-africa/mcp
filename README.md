# Skunkworks Microsoft Cloud MCP

<p align="center">
  <img src="https://brand.skunkworks.africa/assets/product-icons/365-mcp-server/365-mcp-server-light.png" width="88" alt="Skunkworks Microsoft Cloud MCP">
</p>

<p align="center"><strong>Governed Microsoft 365 and Azure operations through MCP.</strong><br>Explicit identity · explicit tenant grants · bounded evidence</p>

<p align="center">
  <a href="https://github.com/skunkworks-africa/mcp/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/skunkworks-africa/mcp/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI status"></a>
  <a href="https://github.com/skunkworks-africa/mcp/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-65e6d1?style=for-the-badge" alt="MIT license"></a>
  <a href="capabilities.json"><img src="https://img.shields.io/badge/capabilities-governed-8e8eff?style=for-the-badge" alt="Governed capabilities"></a>
</p>

> A public MCP reference implementation for securely exposing approved Microsoft cloud operations to ChatGPT and compatible clients. It is not an automatic tenant administrator and it does not grant access by itself.

## Architecture

```mermaid
flowchart LR
    C[ChatGPT or MCP client] --> E[Microsoft Entra ID]
    E --> G[MCP gateway]
    G --> P[Policy and tenant grants]
    P --> M[Microsoft Graph]
    P --> A[Azure capability pack]
    G --> L[Audit and bounded response]
    style C fill:#15154d,stroke:#8e8eff,color:#fff
    style E fill:#15154d,stroke:#8e8eff,color:#fff
    style G fill:#15154d,stroke:#65e6d1,color:#fff
    style P fill:#15154d,stroke:#65e6d1,color:#fff
    style M fill:#15154d,stroke:#ffb4a8,color:#fff
    style A fill:#15154d,stroke:#ffb4a8,color:#fff
    style L fill:#15154d,stroke:#65e6d1,color:#fff
```

## Current capability map

| Pack | Status | Scope |
| --- | --- | --- |
| Microsoft 365 reads | **Available** | Users, licence capacity and service health |
| Azure reads | **Preview** | Subscriptions, VMs, instance view, CPU and cost |
| Microsoft 365 writes | **Proposed / gated** | Dry-run, confirmation, immutable audit ID and policy grant |
| Billing and Partner Center | **Excluded** | No connector is present |

The [capability registry](capabilities.json) is the source of truth for maturity and boundaries.

## Security model

Every protected request is checked through:

1. Entra token signature, issuer, audience, expiry and delegated scope
2. Verified caller identity
3. Explicit tenant grant and operation scope
4. Bounded provider request and projected response
5. Audit event without token or customer-secret material

Write operations are disabled unless the runtime, grant, confirmation, audit and safety controls all pass. Unbounded administration, implicit tenant access, billing actions and credential exchange are outside the product boundary.

## Local development

Requires **Node.js 24+**.

```bash
npm ci --ignore-scripts
cp .env.example .env
cp access-registry.example.json access-registry.json
# Configure only fictional/example values for local development.
npm run build
npm test
npm start
```

The starter binds to `http://127.0.0.1:3000/mcp`. Graph is disabled by default. Never expose a local starter directly to the internet.

## Tool surface

| Tool | Behavior |
| --- | --- |
| `tenants_list_authorized` | Lists configured tenant IDs for the verified principal |
| `users_list` / `users_get` | Bounded Microsoft Graph user reads |
| `licenses_capacity` | Subscribed SKU capacity; never billing data |
| `service_health` | Microsoft 365 subscribed-service health |
| `subscriptions_list` | Azure subscription read when configured; otherwise unavailable |
| `applications_list` | Graph application read when configured; otherwise unavailable |
| `billing_records`, `gdap_relationships`, `policies_list` | Explicitly unavailable connectors |

## Documentation

- [Architecture](ARCHITECTURE.md)
- [Security](SECURITY.md)
- [Entra authentication](docs/AUTHENTICATION.md)
- [Graph runtime](docs/GRAPH-RUNTIME.md)
- [Deployment runbook](docs/DEPLOYMENT.md)
- [Roadmap](ROADMAP.md)
- [Contributing](CONTRIBUTING.md)
- [Capability registry](capabilities.json)

## Connecting to ChatGPT

Use the actual HTTPS MCP endpoint supplied by the operator and configure the matching OAuth security. The project website is not an MCP endpoint. Access remains subject to tenant grants, workspace permissions and the hosted runtime configuration.

Official guide: [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).

## Boundaries and responsible use

Partner Center, billing, policy and distributor integrations are separate concerns and are not implied by Microsoft Graph access. Never commit access tokens, client secrets, private keys, production tenant identifiers, customer data or confidential contracts.

MIT licensed. Independently developed by Skunkworks Africa. Not affiliated with Microsoft or OpenAI.
