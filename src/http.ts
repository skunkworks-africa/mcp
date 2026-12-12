import type { DataverseProbe } from './dataverse.js';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { createHash, randomUUID } from 'node:crypto';
import { authenticate, type VerifyToken } from './auth.js';
import { authorizedTenants, readTenant, tenantIdSchema, type Grants, type Adapter } from './domain.js';
import { makeServer } from './mcp.js';
import { authenticationChallenge, protectedResourceMetadata, type RemoteConfig } from './remote.js';

export interface HttpOptions { dataverse?: DataverseProbe; graphConfigured?: boolean; audit?: (event: Record<string, unknown>) => void; rateLimit?: number }
export function makeHttpApplication(verify: VerifyToken, grants: Grants, adapter: Adapter, remote?: RemoteConfig, options: HttpOptions = {}) {
  const windows = new Map<string, { count: number; expires: number }>();
  const audit = (event: Record<string, unknown>) => {
    try { options.audit?.(event); } catch { /* audit must never break the protected resource */ }
  };
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const requestId = randomUUID();
    const auditBase = { requestId, method: request.method, path: url.pathname.slice(0, 128) };
    if (remote && ['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'].includes(url.pathname)) {
      if (request.method !== 'GET') {
        audit({ ...auditBase, outcome: 'method_denied', httpStatus: 405 });
        return new Response('Method not allowed', { status: 405 });
      }
      return Response.json(protectedResourceMetadata(remote), {
        headers: { 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' }
      });
    }
    if (url.pathname === '/healthz' && request.method === 'GET') {
      return Response.json({ status: 'ok', graphConfigured: options.graphConfigured ?? false, providerConnectivity: 'not_checked_by_health_probe' }, {
        headers: { 'Cache-Control': 'no-store' }
      });
    }
    const dataverseReadiness = /^\/dashboard\/api\/tenant\/([^/]+)\/dataverse-readiness$/.exec(url.pathname);
    const dashboardTenants = url.pathname === '/dashboard/api/tenants';
    const dashboardSummary = /^\/dashboard\/api\/tenant\/([^/]+)\/summary$/.exec(url.pathname);
    if (url.pathname !== '/mcp' && !dashboardTenants && !dashboardSummary && !dataverseReadiness) {
      audit({ ...auditBase, outcome: 'not_found', httpStatus: 404 });
      return new Response('Not found', { status: 404 });
    }
    const principal = await authenticate(request, verify);
    if (!principal) {
      audit({ ...auditBase, outcome: 'authentication_denied', httpStatus: 401 });
      return new Response('Unauthorized', {
        status: 401,
        headers: { 'WWW-Authenticate': authenticationChallenge(remote), 'Cache-Control': 'no-store', 'X-Request-ID': requestId }
      });
    }
    const principalHash = createHash('sha256').update(principal.issuer + '\0' + (principal.objectId ?? principal.subject)).digest('hex');
    if (request.method !== (dashboardTenants || dashboardSummary || dataverseReadiness ? 'GET' : 'POST')) {
      audit({ ...auditBase, principalHash, outcome: 'method_denied', httpStatus: 405 });
      return new Response('Method not allowed', { status: 405, headers: { 'X-Request-ID': requestId } });
    }
    if (authorizedTenants(principal, grants).length === 0) {
      audit({ ...auditBase, principalHash, outcome: 'access_denied', httpStatus: 403 });
      return new Response('Forbidden', { status: 403, headers: { 'X-Request-ID': requestId } });
    }
    const principalKey = principalHash;
    const now = Date.now();
    for (const [key, entry] of windows) if (entry.expires <= now) windows.delete(key);
    let window = windows.get(principalKey);
    if (!window) {
      if (windows.size >= 1000) {
        audit({ ...auditBase, principalHash, outcome: 'capacity_denied', httpStatus: 503 });
        return new Response('Busy', { status: 503, headers: { 'X-Request-ID': requestId } });
      }
      window = { count: 0, expires: now + 60_000 }; windows.set(principalKey, window);
    }
    if (++window.count > (options.rateLimit ?? 60)) {
      audit({ ...auditBase, principalHash, outcome: 'rate_limited', httpStatus: 429 });
      return new Response('Too many requests', { status: 429, headers: { 'Retry-After': '60', 'X-Request-ID': requestId } });
    }
    if (dataverseReadiness) {
      const tenant = tenantIdSchema.safeParse(dataverseReadiness[1]);
      if (!tenant.success || !options.dataverse || !principal.objectId || !options.dataverse.config.probeObjectIds.some(id => id.toLowerCase() === principal.objectId!.toLowerCase()) || options.dataverse.config.tenantId.toLowerCase() !== tenant.data.toLowerCase() ||
          !authorizedTenants(principal, grants).some(t => t.id.toLowerCase() === tenant.data.toLowerCase())) {
        return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-ID': requestId } });
      }
      try {
        const result = await options.dataverse.check();
        audit({ ...auditBase, principalHash, operation: 'dataverse.readiness', outcome: 'success', httpStatus: 200 });
        return Response.json(result, { headers: { 'Cache-Control': 'no-store', 'X-Request-ID': requestId } });
      } catch {
        audit({ ...auditBase, principalHash, operation: 'dataverse.readiness', outcome: 'provider_error', httpStatus: 503 });
        return Response.json({ status: 'unavailable', liveData: false }, { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-ID': requestId } });
      }
    }
    if (dashboardTenants || dashboardSummary) {
      const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };
      if (dashboardTenants) return Response.json({ tenants: authorizedTenants(principal, grants) }, { headers });
      const parsed = tenantIdSchema.safeParse(dashboardSummary![1]);
      if (!parsed.success || !authorizedTenants(principal, grants).some(t => t.id.toLowerCase() === parsed.data.toLowerCase())) {
        audit({ ...auditBase, principalHash, outcome: 'tenant_denied', httpStatus: 404 });
        return new Response('Not found', { status: 404, headers: { 'X-Request-ID': requestId } });
      }
      const [health, licences] = await Promise.allSettled([
        readTenant(principal, grants, parsed.data, 'service.health', adapter),
        readTenant(principal, grants, parsed.data, 'licenses.capacity', adapter)
      ]);
      const safe = (result: PromiseSettledResult<unknown>) => result.status === 'fulfilled'
        ? result.value : { status: 'unavailable', liveData: false };
      const outcome = health.status === 'fulfilled' && licences.status === 'fulfilled' ? 'success' : 'partial';
      audit({ ...auditBase, principalHash, outcome, httpStatus: 200, operation: 'dashboard.read' });
      return Response.json({ tenantId: parsed.data, health: safe(health), licences: safe(licences) }, { headers: { ...headers, 'X-Request-ID': requestId } });
    }
    const reader = request.body?.getReader();
    let size = 0;
    const chunks: Uint8Array[] = [];
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 65_536) {
          await reader.cancel();
          audit({ ...auditBase, principalHash, outcome: 'request_too_large', httpStatus: 413 });
          return new Response('Request too large', { status: 413, headers: { 'X-Request-ID': requestId } });
        }
        chunks.push(value);
      }
    }
    const body = Buffer.concat(chunks).toString('utf8');
    let method = 'invalid'; let tool: string | undefined;
    try {
      const rpc = JSON.parse(body);
      if (typeof rpc.method === 'string') method = rpc.method.slice(0, 64);
      if (rpc.method === 'tools/call' && typeof rpc.params?.name === 'string') tool = rpc.params.name.slice(0, 64);
    } catch { /* The SDK will return a protocol error. */ }
    const handler = createMcpHandler(() => makeServer(principal, grants, adapter, remote?.advertisedScope ?? remote?.scope));
    try {
      const response = await handler.fetch(new Request(request.url, { method: request.method, headers: request.headers, body }));
      response.headers.set('Cache-Control', 'no-store');
      response.headers.set('X-Request-ID', requestId);
      // Never log bearer tokens, raw identities, arguments or provider response data.
      audit({ ...auditBase, principalHash, method: method.slice(0, 64), tool, outcome: response.ok ? 'success' : 'provider_or_protocol_error', httpStatus: response.status });
      return response;
    }
    finally { await handler.close(); }
  };
}
