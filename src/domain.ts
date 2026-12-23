import { z } from 'zod';

export const tenantIdSchema = z.uuid();
export const operationSchema = z.enum([
  'users.list', 'users.get', 'licenses.capacity', 'service.health',
  'subscriptions.list', 'billing.records', 'gdap.relationships',
  'policies.list', 'applications.list'
]);
export const readOperations = operationSchema.options;
export const writeOperationSchema = z.enum([
  'applications.create', 'applications.appRoles.write',
  'servicePrincipals.create', 'servicePrincipals.appRoleAssignments.write'
]);
export const writeOperations = writeOperationSchema.options;
export const allOperations = [...readOperations, ...writeOperations] as const;
const tenantGrantSchema = z.object({
  id: tenantIdSchema,
  name: z.string().min(1),
  status: z.enum(['active', 'suspended', 'revoked']).optional(),
  operations: z.array(z.enum(allOperations)).min(1).max(allOperations.length).optional(),
  expiresAt: z.iso.datetime({ offset: true }).optional(),
  consent: z.object({
    consentId: z.uuid(), termsVersion: z.string().min(1).max(64),
    grantedAt: z.iso.datetime({ offset: true }),
    expiresAt: z.iso.datetime({ offset: true }).optional(),
    revokedAt: z.iso.datetime({ offset: true }).optional()
  }).strict().optional()
}).strict();
export const grantsSchema = z.array(z.object({
  issuer: z.url(),
  subject: z.string().min(1).optional(),
  objectId: z.uuid().optional(),
  tenants: z.array(tenantGrantSchema).max(1000)
}).strict().refine(g => Boolean(g.subject) !== Boolean(g.objectId), 'Use exactly one of subject or Entra objectId'));

export type Grants = z.infer<typeof grantsSchema>;
export interface Principal { issuer: string; subject: string; objectId?: string }
export type Operation = z.infer<typeof operationSchema>;

export interface ReadOptions { limit?: number; cursor?: string; userId?: string }
export interface WriteRequest { auditId: string; confirmation: 'confirmed'; payload: Record<string, unknown> }

export interface Adapter {
  read(operation: Operation, tenantId: string, options?: ReadOptions): Promise<unknown>
  write?(operation: z.infer<typeof writeOperationSchema>, tenantId: string, request: WriteRequest): Promise<unknown>
}

export class UnavailableAdapter implements Adapter {
  async read(operation: Operation, tenantId: string) {
    return {
      status: 'connector_unavailable', operation, tenantId, liveData: false,
      message: 'No Microsoft Graph, Partner Center, or distributor connector is configured. No provider request was made.'
    };
  }
}

export function authorizedTenants(principal: Principal, grants: Grants) {
  return grants
    .filter(g => g.issuer === principal.issuer && (g.objectId
      ? g.objectId.toLowerCase() === principal.objectId?.toLowerCase()
      : g.subject === principal.subject))
    .flatMap(g => g.tenants)
    .filter(t => (t.status ?? 'active') === 'active' && (!t.expiresAt || Date.parse(t.expiresAt) > Date.now()))
    .filter(t => !t.consent || (!t.consent.revokedAt && (!t.consent.expiresAt || Date.parse(t.consent.expiresAt) > Date.now())))
    .filter((t, i, all) => all.findIndex(x => x.id.toLowerCase() === t.id.toLowerCase()) === i);
}

export class TenantAccessDenied extends Error {
  constructor() { super('Tenant access denied'); }
}

export async function readTenant(
  principal: Principal, grants: Grants, tenantId: string,
  operation: Operation, adapter: Adapter, options?: ReadOptions
) {
  const parsed = tenantIdSchema.parse(tenantId).toLowerCase();
  const grant = authorizedTenants(principal, grants).find(t => t.id.toLowerCase() === parsed);
  if (!grant) {
    throw new TenantAccessDenied();
  }
  if (grant.operations && !grant.operations.includes(operation)) throw new TenantAccessDenied();
  return adapter.read(operation, parsed, options);
}
