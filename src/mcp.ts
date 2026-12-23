import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import {
  authorizedTenants, readTenant, tenantIdSchema, TenantAccessDenied, readOperations, writeOperations, writeOperationSchema,
  type Principal, type Grants, type Adapter, type Operation, type ReadOptions, type WriteRequest
} from './domain.js';

export function makeServer(principal: Principal, grants: Grants, adapter: Adapter, requiredScope?: string) {
  const server = new McpServer({ name: 'skunkworks-microsoft-cloud-mcp', version: '0.4.0' });
  const result = (value: unknown, isError = false) => ({
    content: [{ type: 'text' as const, text: JSON.stringify(value) }], isError
  });
  const security = requiredScope ? {
    _meta: { securitySchemes: [{ type: 'oauth2', scopes: [requiredScope] }] }
  } : {};
  const annotations = {
    readOnlyHint: true, destructiveHint: false,
    idempotentHint: true, openWorldHint: true
  };
  server.registerTool('tenants_list_authorized', {
    description: "List active tenant grants from this identity's local access registry, including permitted read operations and expiry. Not Microsoft customer discovery.",
    inputSchema: z.object({}).strict(), annotations, ...security
  }, async () => result({
    source: 'local_access_registry',
    liveData: false,
    tenants: authorizedTenants(principal, grants).map(({ id, name, operations, expiresAt }) => ({
      id, name, operations: operations ?? readOperations, ...(expiresAt ? { expiresAt } : {})
    }))
  }));

  const operations: Operation[] = [
    'users.list', 'licenses.capacity', 'subscriptions.list',
    'billing.records', 'gdap.relationships', 'policies.list', 'applications.list', 'service.health', 'users.get'
  ];
  for (const operation of operations) {
    server.registerTool(operation.replace('.', '_'), {
      description: ['users.list','users.get','licenses.capacity','service.health'].includes(operation)
        ? `Read ${operation} from Microsoft Graph for an explicitly authorized tenant. Returns connector_unavailable when Graph is not configured. License capacity is not billing data.`
        : `Read ${operation} for an authorized tenant. This provider is not implemented and returns connector_unavailable.`,
      inputSchema: z.object({ tenantId: tenantIdSchema,
        ...(operation === 'users.get' ? { userId: tenantIdSchema } : {}),
        ...(operation === 'users.list' ? { limit: z.number().int().min(1).max(100).optional() } : {}),
        ...(['users.list','licenses.capacity','service.health'].includes(operation)
          ? { cursor: z.string().min(1).max(8192).optional() } : {})
      }).strict(),
      annotations, ...security
    }, async ({ tenantId, ...options }) => {
      try {
        const value = await readTenant(principal, grants, tenantId, operation, adapter, options as ReadOptions);
        return result(value, Boolean(value && typeof value === 'object' && 'status' in value && value.status !== 'ok'));
      }
      catch (error) {
        if (error instanceof TenantAccessDenied) return result({ status: 'access_denied', message: error.message }, true);
        return result({ status: 'internal_error', message: 'Provider read failed; contact the service operator.' }, true);
      }
    });
  }
  for (const operation of writeOperations) {
    server.registerTool(operation.replace('.', '_'), {
      description: `Governed Microsoft Graph write: ${operation}. Requires an explicit tenant grant, confirmation and audit ID.`,
      inputSchema: z.object({
        tenantId: tenantIdSchema,
        auditId: z.string().min(8).max(128).regex(/^[A-Za-z0-9._:-]+$/),
        confirmation: z.literal('confirmed'),
        payload: z.record(z.string(), z.unknown())
      }).strict(), annotations: { ...annotations, readOnlyHint: false, destructiveHint: false, idempotentHint: false }, ...security
    }, async ({ tenantId, auditId, confirmation, payload }) => {
      try {
        const grant = authorizedTenants(principal, grants).find(t => t.id.toLowerCase() === tenantId.toLowerCase());
        if (!grant || (grant.operations && !grant.operations.includes(operation))) return result({ status: 'access_denied', message: 'Write operation is not granted for this tenant.' }, true);
        if (!adapter.write) return result({ status: 'connector_unavailable', message: 'Microsoft Graph write connector is disabled.' }, true);
        return result(await adapter.write(operation, tenantId, { auditId, confirmation, payload } as WriteRequest));
      } catch { return result({ status: 'internal_error', message: 'Provider write failed; contact the service operator.' }, true); }
    });
  }
  return server;
}
