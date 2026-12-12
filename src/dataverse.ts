import { ClientAssertionCredential, ManagedIdentityCredential } from '@azure/identity';
import { tenantIdSchema } from './domain.js';

export interface DataverseConfig { origin: string; tenantId: string; clientId: string; identityClientId: string; organizationId: string; probeObjectIds: string[] }
export function dataverseConfig(env: NodeJS.ProcessEnv): DataverseConfig | undefined {
  if (!env.DATAVERSE_ENABLED || env.DATAVERSE_ENABLED === 'false') return undefined;
  if (env.DATAVERSE_ENABLED !== 'true') throw new Error('Invalid DATAVERSE_ENABLED');
  const url = new URL(env.DATAVERSE_URL ?? '');
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.crm[0-9]*\.dynamics\.com$/.test(url.hostname) ||
      url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Dataverse must be an explicit global-cloud environment origin');
  }
  return { origin: url.origin, tenantId: tenantIdSchema.parse(env.DATAVERSE_TENANT_ID),
    clientId: tenantIdSchema.parse(env.DATAVERSE_CLIENT_ID), identityClientId: tenantIdSchema.parse(env.AZURE_CLIENT_ID),
    organizationId: tenantIdSchema.parse(env.DATAVERSE_ORGANIZATION_ID),
    probeObjectIds: (env.DATAVERSE_PROBE_OBJECT_IDS ?? '').split(',').map(v => tenantIdSchema.parse(v.trim())) };
}

/** Separate application identity: Graph consent never authorises Dataverse access. */
export function dataverseTokenProvider(config: DataverseConfig): () => Promise<string> {
  const identity = new ManagedIdentityCredential({ clientId: config.identityClientId });
  const credential = new ClientAssertionCredential(config.tenantId, config.clientId, async () => {
    const assertion = await identity.getToken('api://AzureADTokenExchange/.default');
    if (!assertion) throw new Error('Managed identity assertion unavailable');
    return assertion.token;
  });
  return async () => {
    const token = await credential.getToken(config.origin + '/.default');
    if (!token) throw new Error('Dataverse token unavailable');
    return token.token;
  };
}

/** A bounded readiness read, never a general URL, OData or customer-record proxy. */
export class DataverseProbe {
  constructor(readonly config: DataverseConfig, private token: () => Promise<string>, private request: typeof fetch = fetch) {}
  async check() {
    const bearer = await this.token();
    const response = await this.request(this.config.origin + '/api/data/v9.2/WhoAmI', {
      method: 'GET', headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) { await response.body?.cancel(); throw new Error('Dataverse readiness read failed'); }
    const data = await response.json() as Record<string, unknown>;
    if (tenantIdSchema.parse(data.OrganizationId).toLowerCase() !== this.config.organizationId.toLowerCase()) {
      throw new Error('Dataverse organization mismatch');
    }
    tenantIdSchema.parse(data.UserId); tenantIdSchema.parse(data.BusinessUnitId);
    return { status: 'ok', source: 'dataverse', liveData: true, authenticated: true,
      organizationMatched: true, fetchedAt: new Date().toISOString(), writePermissionsVerified: false };
  }
}
