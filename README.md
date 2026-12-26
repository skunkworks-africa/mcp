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

## Current capability map

**Public source:** https://github.com/skunkworks-africa/mcp  
**Project website:** https://365-mcp.skunkworks.africa/

The [capability registry](capabilities.json) is the source of truth for maturity and boundaries.

> **Current status:** The repository contains governed Microsoft Graph reads, Azure preview reads, and explicitly gated Microsoft 365 write-tool implementations. Hosted availability and tenant access remain operator-managed; a source checkout alone does not provision a hosted service.

## What is in the box

| Capability pack | Maturity | Scope |
| --- | --- | --- |
| Microsoft 365 reads | **Available** | Users, licence capacity and service health |
| Azure reads | **Preview** | Subscriptions, VMs, instance view, CPU and cost |
| Microsoft 365 writes | **Proposed / gated** | Dry-run, confirmation, immutable audit ID and policy grant required |
| Billing and Partner Center | **Excluded** | No connector is present |

The [capability registry](capabilities.json) is the source of truth for maturity and boundaries.

Every protected request is checked through:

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

Local development keeps Graph disabled by default. The managed deployment enables only fixed operations for explicitly approved tenant grants, with per-grant operation scope and optional expiry. [Configure the Graph runtime](docs/GRAPH-RUNTIME.md) with a separate consented application and an assigned reader role. Partner Center, billing, policies, and distributor connectors remain unavailable. Write tools are disabled unless the runtime flag, grant, confirmation and audit controls all pass.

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
