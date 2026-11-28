import { BadRequestException } from '@nestjs/common';

import { ClientDeliveryService } from './client-delivery.service';

const tenant = 'tenant-1';
const actor = { tenantId: tenant, userId: 'user-1', role: 'admin' };
const proposal = {
  id: 'proposal-1',
  status: 'accepted',
  title: 'Website care',
  requirements: 'Confirm the homepage copy',
  content: null,
  validUntil: null,
  companyId: 'company-1',
  prospectId: 'prospect-1',
  leadId: 'lead-1',
  companyName: 'Northwind',
};

function deliveryRow(status = 'awaiting_kickoff') {
  return {
    id: 'delivery-1',
    tenantId: tenant,
    companyId: 'company-1',
    proposalId: 'proposal-1',
    prospectId: 'prospect-1',
    title: 'Website care',
    scopeExcerpt: 'Confirm the homepage copy',
    status,
    ownerId: null,
    startAt: null,
    expectedCompletionAt: null,
    completedAt: null,
    outcome: null,
    planConfirmedAt: null,
    createdBy: 'user-1',
    createdAt: new Date('2026-11-01T00:00:00.000Z'),
    updatedAt: new Date('2026-11-01T00:00:00.000Z'),
  };
}

describe('ClientDeliveryService', () => {
  const records = {
    proposal: jest.fn(),
    byProposal: jest.fn(),
    insertDelivery: jest.fn(),
    delivery: jest.fn(),
    updateDelivery: jest.fn(),
    addEvent: jest.fn(),
    hasEvent: jest.fn(),
    milestones: jest.fn(),
    onboarding: jest.fn(),
    scopeChanges: jest.fn(),
    risks: jest.fn(),
    companyTasks: jest.fn(),
    draft: jest.fn(),
    saveDraft: jest.fn<Promise<unknown>, [string, string, string, string]>(),
    insertMilestone: jest.fn(),
    audit: jest.fn(),
    snapshot: jest.fn(),
    list: jest.fn(),
  };
  const workflows = { dispatchEvent: jest.fn() };
  const exceptions = {
    recordDrafts: jest.fn<
      Promise<unknown>,
      [string, Array<{ category: string; exceptionKey: string }>]
    >(),
  };
  const tasks = { createTask: jest.fn() };
  const approvals = {
    propose: jest.fn(),
    approve: jest.fn(),
    reject: jest.fn(),
    onDecision: jest.fn(),
  };

  function service() {
    return new ClientDeliveryService(
      records as never,
      tasks as never,
      exceptions as never,
      workflows as never,
      approvals as never,
    );
  }

  beforeEach(() => {
    jest.resetAllMocks();
    records.hasEvent.mockResolvedValue(false);
    records.addEvent.mockResolvedValue(undefined);
    records.audit.mockResolvedValue(undefined);
    workflows.dispatchEvent.mockResolvedValue({ started: 1, failed: 0 });
    records.milestones.mockResolvedValue([]);
    records.onboarding.mockResolvedValue([]);
    records.scopeChanges.mockResolvedValue([]);
    records.risks.mockResolvedValue([]);
    records.companyTasks.mockResolvedValue([]);
  });

  it('opens one delivery for an accepted proposal and does not repeat the workflow event', async () => {
    records.proposal.mockResolvedValue(proposal);
    records.byProposal.mockResolvedValueOnce(null);
    records.insertDelivery.mockResolvedValue(deliveryRow());
    const created = await service().create(actor, 'proposal-1');
    expect(created.companyName).toBe('Northwind');
    expect(created.revenue).toBeNull();
    expect(records.insertDelivery).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: tenant, proposalId: 'proposal-1' }),
    );
    records.byProposal.mockResolvedValue(deliveryRow());
    records.delivery.mockResolvedValue({
      delivery: deliveryRow(),
      companyName: 'Northwind',
    });
    await service().create(actor, 'proposal-1');
    expect(records.insertDelivery).toHaveBeenCalledTimes(1);
    records.hasEvent.mockResolvedValue(true);
    await service().create({ ...actor, tenantId: tenant }, 'proposal-1');
    expect(workflows.dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it('rejects a delivery for a proposal that is not accepted and for another tenant lookup', async () => {
    records.proposal.mockResolvedValueOnce({ ...proposal, status: 'sent' });
    await expect(service().create(actor, 'proposal-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    records.proposal.mockResolvedValueOnce(null);
    await expect(service().create(actor, 'proposal-2')).rejects.toThrow(
      'not found',
    );
  });

  it('confirms a draft without creating tasks and keeps the communication unsent', async () => {
    records.delivery.mockResolvedValue({
      delivery: deliveryRow(),
      companyName: 'Northwind',
    });
    records.proposal.mockResolvedValue(proposal);
    await service().generatePlan(actor, 'delivery-1');
    const saved = records.saveDraft.mock.calls[0]?.[2] ?? '';
    expect(saved).toContain('"modelCalled":false');
    expect(saved).not.toContain('$');
    records.draft.mockResolvedValue({ body: saved, missing: '' });
    records.insertMilestone.mockResolvedValue({ id: 'mile-1' });
    const reviewed = await service().reviewPlan(actor, 'delivery-1');
    expect(reviewed).toEqual({
      created: 1,
      tasksCreated: 0,
      proposalChanged: false,
    });
    expect(tasks.createTask).not.toHaveBeenCalled();
    const draft = await service().draft(actor, 'delivery-1', 'kickoff');
    expect(draft.sent).toBe(false);
    expect(draft.body).not.toMatch(/\$|%/);
  });

  it('does not complete a delivery that still has an open milestone', async () => {
    records.delivery.mockResolvedValue({
      delivery: deliveryRow('ready_for_completion'),
      companyName: 'Northwind',
    });
    records.milestones.mockResolvedValue([
      { id: 'mile-1', status: 'in_progress', taskId: null },
    ]);
    await expect(
      service().complete(actor, 'delivery-1', 'Work reviewed.'),
    ).rejects.toThrow('milestone');
    expect(records.updateDelivery).not.toHaveBeenCalled();
  });

  it('submits a scope change to approval and does not edit the proposal', async () => {
    records.scopeChange = jest.fn().mockResolvedValue({
      id: 'change-1',
      deliveryId: 'delivery-1',
      status: 'draft',
      description: 'The client asked to change the scope.',
    });
    records.updateScope = jest
      .fn()
      .mockResolvedValue({ id: 'change-1', status: 'under_review' });
    approvals.propose.mockResolvedValue({
      required: true,
      approval: { id: 'approval-1' },
    });
    const updated = await service().submitScope(
      actor,
      'delivery-1',
      'change-1',
    );
    expect(updated?.status).toBe('under_review');
    expect(approvals.propose).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: 'delivery.scope_change',
        tenantId: tenant,
      }),
    );
    expect(JSON.stringify(approvals.propose.mock.calls)).not.toContain('price');
  });

  it('records a workflow failure without hiding the delivery', async () => {
    records.proposal.mockResolvedValue(proposal);
    records.byProposal.mockResolvedValue(null);
    records.insertDelivery.mockResolvedValue(deliveryRow());
    workflows.dispatchEvent.mockResolvedValue({ started: 0, failed: 1 });
    await service().create(actor, 'proposal-1');
    const drafts = exceptions.recordDrafts.mock.calls[0]?.[1] ?? [];
    expect(drafts[0]?.category).toBe('workflow');
    expect(drafts[0]?.exceptionKey).toContain('delivery:workflow');
    expect(exceptions.recordDrafts.mock.calls[0]?.[0]).toBe(tenant);
  });

  it('returns analytics without revenue, satisfaction, or a success rate', async () => {
    records.snapshot.mockResolvedValue({
      deliveries: [deliveryRow('active_delivery')],
      milestones: [],
      risks: [],
      onboarding: [],
      scope: [],
    });
    const summary = await service().analytics(tenant);
    expect(summary.revenue).toBeNull();
    expect(summary.satisfaction).toBeNull();
    expect(summary.successRate).toBeNull();
    expect(summary.active).toBe(1);
  });
});
