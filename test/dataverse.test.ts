import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataverseConfig, DataverseProbe } from '../src/dataverse.js';
import { makeHttpApplication } from '../src/http.js';
import { UnavailableAdapter, type Grants } from '../src/domain.js';
const tid = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const env = { DATAVERSE_ENABLED: 'true', DATAVERSE_PROBE_OBJECT_IDS: tid, DATAVERSE_URL: 'https://staging.crm14.dynamics.com', DATAVERSE_TENANT_ID: tid, DATAVERSE_CLIENT_ID: other, AZURE_CLIENT_ID: other, DATAVERSE_ORGANIZATION_ID: other };
const config = dataverseConfig(env)!;

test('Dataverse is opt in and rejects arbitrary origins or missing expected organisation', () => {
  assert.equal(dataverseConfig({}), undefined);
  for (const url of ['http://staging.crm14.dynamics.com', 'https://evil.test', 'https://staging.crm14.dynamics.com/api/', 'https://user:pass@staging.crm14.dynamics.com', 'https://staging.crm14.dynamics.com?x=1']) {
    assert.throws(() => dataverseConfig({ ...env, DATAVERSE_URL: url }));
  }
  assert.throws(() => dataverseConfig({ ...env, DATAVERSE_ORGANIZATION_ID: '' }));
  assert.throws(() => dataverseConfig({ ...env, DATAVERSE_ENABLED: 'yes' }));
});

test('readiness performs only WhoAmI and projects away raw identity and provider fields', async () => {
  const probe = new DataverseProbe(config, async () => 'secret', async (url, init) => {
    assert.equal(url, config.origin + '/api/data/v9.2/WhoAmI');
    assert.equal(init?.method, 'GET'); assert.equal(init?.redirect, 'error');
    assert.equal((init?.headers as Record<string,string>).Authorization, 'Bearer secret');
    return Response.json({ OrganizationId: other, UserId: tid, BusinessUnitId: tid, leaked: 'sensitive' });
  });
  const result = await probe.check();
  assert.equal(result.organizationMatched, true);
  assert.equal(result.writePermissionsVerified, false);
  assert.equal(JSON.stringify(result).includes('sensitive'), false);
  await assert.rejects(new DataverseProbe(config, async () => '', async () => Response.json({ OrganizationId: tid })).check());
});

test('readiness requires authentication and exact tenant grant before tokens or network', async () => {
  let calls = 0;
  const probe = new DataverseProbe(config, async () => { calls++; return 'secret'; }, async () => new Response('private upstream data', { status: 403 }));
  const principal = { issuer: 'https://issuer.test/', subject: 'approved', objectId: tid };
  const grants: Grants = [{ ...principal, tenants: [{ id: tid, name: 'staging' }] }];
  const app = makeHttpApplication(async token => { if (token !== 'approved') throw Error(); return principal; }, grants, new UnavailableAdapter(), undefined, { dataverse: probe });
  const get = (tenant: string, token?: string, method='GET') => app(new Request(`https://mcp.test/dashboard/api/tenant/${tenant}/dataverse-readiness`, { method, headers: token ? { Authorization: `Bearer ${token}` } : {} }));
  assert.equal((await get(tid)).status, 401);
  assert.equal((await get(other, 'approved')).status, 404);
  assert.equal((await get(tid, 'approved', 'POST')).status, 405);
  assert.equal(calls, 0);
  const response = await get(tid, 'approved');
  assert.equal(response.status, 503); assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { status: 'unavailable', liveData: false });
  grants.splice(0);
  assert.equal((await get(tid, 'approved')).status, 403);
  assert.equal(calls, 1);
});
