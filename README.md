# Skunkworks Microsoft Cloud MCP

<p align="center">
  <img src="https://brand.skunkworks.africa/assets/product-icons/365-mcp-server/365-mcp-server-light.png" width="88" alt="Skunkworks Microsoft Cloud MCP">
</p>

<p align="center"><strong>Governed Microsoft 365 and Azure operations through MCP.</strong><br>Explicit identity. Explicit tenant grants. Bounded evidence.</p>

<p align="center">
  <a href="https://github.com/skunkworks-africa/mcp/actions"><img src="https://img.shields.io/github/actions/workflow/status/skunkworks-africa/mcp/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI status"></a>
  <a href="https://github.com/skunkworks-africa/mcp/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-65e6d1?style=for-the-badge" alt="MIT license"></a>
  <a href="capabilities.json"><img src="https://img.shields.io/badge/capabilities-governed-8e8eff?style=for-the-badge" alt="Governed capabilities"></a>
</p>

<p align="center"><img src="assets/readme-architecture.svg" alt="Architecture: ChatGPT to Entra ID to the MCP gateway, then bounded Microsoft 365 and Azure capability packs"></p>

The umbrella product contains separately governed **Microsoft 365** and **Azure** capability packs. The package and repository identifiers remain unchanged for compatibility. See the machine-readable [capability registry](capabilities.json) for `available`, `preview`, `proposed` and `excluded` functions.

[![Public developer preview](https://img.shields.io/badge/status-developer_preview-146a67)](https://365-mcp.skunkworks.africa/) [![MIT License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Public source:** https://github.com/skunkworks-africa/mcp  
**Project website:** https://365-mcp.skunkworks.africa/

An independent, publicly developed Model Context Protocol (MCP) project for secure **Microsoft 365, CSP customer and licensing administration** through ChatGPT and compatible clients.

> **Current status:** The repository contains governed Microsoft Graph reads, Azure preview reads, and explicitly gated Microsoft 365 write-tool implementations. Hosted availability and tenant access remain operator-managed; a source checkout alone does not provision a hosted service.

## What is in the box

| Capability pack | Maturity | Scope |
| --- | --- | --- |
| Microsoft 365 reads | **Available** | Users, licence capacity and service health |
| Azure reads | **Preview** | Subscriptions, VMs, instance view, CPU and cost |
| Microsoft 365 writes | **Proposed / gated** | Dry-run, confirmation, immutable audit ID and policy grant required |
| Billing and Partner Center | **Excluded** | No connector is present |

The [capability registry](capabilities.json) is the source of truth for maturity and boundaries.

## Download

Download the [complete source ZIP](https://github.com/skunkworks-africa/mcp/archive/refs/heads/main.zip), or clone:

```bash
git clone https://github.com/skunkworks-africa/mcp.git
cd mcp
```

## Local development

Requires **Node.js 24+**.

```bash
npm ci --ignore-scripts
cp .env.example .env
cp access-registry.example.json access-registry.json
# Edit the four example settings to match a JWT issuer you control.
# Load your .env variables in your shell (or with your preferred secret manager).
npm run build
npm test
npm start
```

The prototype binds to `http://127.0.0.1:3000/mcp`, validates a JWT bearer token with configured issuer/audience/JWKS and checks tenant grants on the server. Example values are deliberately nonfunctional. Never expose the starter directly to the internet.

### Available tool names

| Tool | Behavior |
| --- | --- |
| `tenants_list_authorized` | Lists locally configured tenant IDs for the verified principal |
| `users_list` | Bounded Graph user page when configured; otherwise `connector_unavailable` |
| `users_get` | Read one user by object UUID |
| `licenses_capacity` | Graph subscribed SKU capacity; never billing data |
| `service_health` | Microsoft 365 subscribed-service health |
| `subscriptions_list` | `connector_unavailable` |
| `billing_records` | `connector_unavailable` |
| `gdap_relationships` | `connector_unavailable` |
| `policies_list` | `connector_unavailable` |
| `applications_list` | `connector_unavailable` |

Local development keeps Graph disabled by default. The managed deployment enables only fixed operations for explicitly approved tenant grants, with per-grant operation scope and optional expiry. [Configure the Graph runtime](docs/GRAPH-RUNTIME.md) with a separate consented application and an assigned reader role. Partner Center, billing, policies, and distributor connectors remain unavailable. Write tools are disabled unless the runtime flag, grant, confirmation and audit controls all pass.

## Entra authentication and remote deployment

See the [Entra identity and OAuth setup guide](docs/AUTHENTICATION.md), [Graph runtime and deployment configuration](docs/GRAPH-RUNTIME.md) and [remote deployment runbook](docs/DEPLOYMENT.md). Graph mode validates token signature, home tenant, v2 audience, expiration, delegated scope, reader role and explicit customer-tenant grants. Registration and hosting are operator-managed. Never paste private tenant IDs or credentials in public issues or GitHub source.

## Connecting to ChatGPT

ChatGPT on the web supports custom MCP servers through **Plugins → + → Add custom MCP server**, subject to plan and workspace permissions. Enter the **actual HTTPS MCP endpoint** supplied by the operator, configure the appropriate OAuth security, review tool scopes and install the plugin. The project website URL is **not** an MCP endpoint. The hosted runtime is protected and read-only; a source checkout alone does not provision a service.

Official instructions: [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).

## CSP integration limitations

**Microsoft does not support Partner Center API access for indirect resellers.** Eligible partner-role access, Microsoft Graph delegated tenant access, distributor API authorization and customer billing access are separate concerns. [Microsoft documentation](https://learn.microsoft.com/en-us/partner-center/developer/get-started).

See [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY.md](SECURITY.md), [ROADMAP.md](ROADMAP.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

**Public code, private credentials.** Never submit access tokens, production tenant identifiers, customer data, invoice records or confidential contracts.

MIT licensed. Independently developed by Skunkworks Africa. Not affiliated with Microsoft or OpenAI.
