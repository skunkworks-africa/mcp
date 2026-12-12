import { createHash, randomUUID } from 'node:crypto';

export type AuditEvent = Readonly<{ auditId: string; sequence: number; occurredAt: string; type: string; actorHash: string; subject: string; previousDigest: string | null; digest: string }>;

export class ImmutableAuditLog {
  readonly #events: AuditEvent[] = [];
  append(input: { type: string; actor: string; subject: string }, now = new Date()): AuditEvent {
    if (!input.type || !input.actor || !input.subject) throw new Error('Audit event fields are required');
    const previousDigest = this.#events.at(-1)?.digest ?? null;
    const base = { auditId: randomUUID(), sequence: this.#events.length + 1, occurredAt: now.toISOString(), type: input.type, actorHash: createHash('sha256').update(input.actor).digest('hex'), subject: input.subject, previousDigest };
    const event = Object.freeze({ ...base, digest: createHash('sha256').update(JSON.stringify(base)).digest('hex') });
    this.#events.push(event);
    return event;
  }
  list(): readonly AuditEvent[] { return Object.freeze([...this.#events]); }
  verify(): boolean { return this.#events.every((event, index) => { const { digest, ...base } = event; return event.sequence === index + 1 && event.previousDigest === (this.#events[index - 1]?.digest ?? null) && createHash('sha256').update(JSON.stringify(base)).digest('hex') === digest; }); }
}

export type ChangeProposal = Readonly<{ proposalId: string; tenantId: string; operation: string; target: string; dryRunDigest: string; createdBy: string; createdAt: string; expiresAt: string; approval?: Readonly<{ approvedBy: string; approvedAt: string }> }>;

export function proposeChange(input: { tenantId: string; operation: string; target: string; dryRun: unknown; createdBy: string; ttlMinutes?: number }, now = new Date()): ChangeProposal {
  if (!input.tenantId || !input.operation || !input.target || !input.createdBy || input.dryRun === undefined) throw new Error('A bounded target and dry-run result are required');
  const ttl = input.ttlMinutes ?? 15;
  if (!Number.isInteger(ttl) || ttl < 1 || ttl > 60) throw new Error('Approval TTL must be between 1 and 60 minutes');
  return Object.freeze({ proposalId: randomUUID(), tenantId: input.tenantId, operation: input.operation, target: input.target, dryRunDigest: createHash('sha256').update(JSON.stringify(input.dryRun)).digest('hex'), createdBy: input.createdBy, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + ttl * 60_000).toISOString() });
}

export function approveChange(proposal: ChangeProposal, approvedBy: string, now = new Date()): ChangeProposal {
  if (!approvedBy || approvedBy === proposal.createdBy) throw new Error('Approval requires a separate identified approver');
  if (proposal.approval) throw new Error('Proposal is already approved');
  if (Date.parse(proposal.expiresAt) <= now.getTime()) throw new Error('Proposal has expired');
  return Object.freeze({ ...proposal, approval: Object.freeze({ approvedBy, approvedAt: now.toISOString() }) });
}

export function authorizeExecution(proposal: ChangeProposal, dryRun: unknown, now = new Date()): void {
  if (!proposal.approval) throw new Error('Explicit approval is required');
  if (Date.parse(proposal.expiresAt) <= now.getTime()) throw new Error('Approval has expired');
  if (createHash('sha256').update(JSON.stringify(dryRun)).digest('hex') !== proposal.dryRunDigest) throw new Error('Dry-run result no longer matches the approved proposal');
}
