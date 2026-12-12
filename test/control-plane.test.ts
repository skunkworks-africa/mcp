import assert from 'node:assert/strict';
import test from 'node:test';
import { approveChange, authorizeExecution, ImmutableAuditLog, proposeChange } from '../src/control-plane.js';

test('write proposal requires a dry run and separate, unexpired approval', () => {
  const now = new Date('2026-12-12T00:00:00Z');
  const proposal = proposeChange({ tenantId: 'synthetic', operation: 'vm.start', target: 'lab-vm', dryRun: { changes: 1 }, createdBy: 'operator' }, now);
  assert.throws(() => authorizeExecution(proposal, { changes: 1 }, now), /approval/i);
  assert.throws(() => approveChange(proposal, 'operator', now), /separate/i);
  const approved = approveChange(proposal, 'approver', now);
  assert.doesNotThrow(() => authorizeExecution(approved, { changes: 1 }, now));
  assert.throws(() => authorizeExecution(approved, { changes: 2 }, now), /no longer matches/i);
  assert.throws(() => authorizeExecution(approved, { changes: 1 }, new Date('2026-12-12T00:16:00Z')), /expired/i);
});

test('audit events have immutable IDs and a verifiable hash chain', () => {
  const log = new ImmutableAuditLog();
  const first = log.append({ type: 'change.proposed', actor: 'operator', subject: 'proposal-1' });
  const second = log.append({ type: 'change.approved', actor: 'approver', subject: 'proposal-1' });
  assert.notEqual(first.auditId, second.auditId);
  assert.equal(second.previousDigest, first.digest);
  assert.equal(log.verify(), true);
  assert.throws(() => { (first as { type: string }).type = 'changed'; }, TypeError);
});
