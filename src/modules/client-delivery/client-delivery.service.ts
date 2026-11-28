import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';

import { ApprovalExecutorRegistry } from '../../ai/approvals/approval-executor.registry';
import { ApprovalService } from '../../ai/approvals/approval.service';
import { TaskService } from '../../ai/agents/task/task.service';
import { acceptDraftText } from '../omnichannel/communication-rules';
import { ExceptionService } from '../exceptions/exception.service';
import { WorkflowService } from '../workflows/workflow.service';
import { ClientDeliveryRepository } from './client-delivery.repository';
import {
  answerDeliveryQuestion,
  buildOnboarding,
  canTransitionDelivery,
  canTransitionMilestone,
  completionBlockers,
  DELIVERY_STATUSES,
  deliveryDraft,
  deliveryExceptions,
  deliveryProgress,
  deliveryTaskMarker,
  draftDeliveryPlan,
  assessDelivery,
  scopeMentions,
  summarizeDeliveries,
  topRiskLevel,
  type DeliveryStatus,
  type MilestoneStatus,
} from './delivery-rules';

type Actor = { tenantId: string; userId: string; role?: string };
const MONEY = /[%$€£]/;

@Injectable()
export class ClientDeliveryService implements OnModuleInit {
  constructor(
    private readonly records: ClientDeliveryRepository,
    @Optional() private readonly tasks?: TaskService,
    @Optional() private readonly exceptions?: ExceptionService,
    @Optional() private readonly workflows?: WorkflowService,
    @Optional() private readonly approvals?: ApprovalService,
    @Optional() private readonly executors?: ApprovalExecutorRegistry,
  ) {}

  onModuleInit() {
    this.executors?.register('delivery.scope_change', {
      validate: async (record) => {
        const id = payloadId(record.proposedPayload.scopeChangeId);
        const row = await this.records.scopeChange(record.tenantId, id);
        if (!row || row.deliveryId !== record.proposedPayload.deliveryId) {
          throw new BadRequestException(
            'Scope change was not found for this tenant.',
          );
        }
      },
      execute: async (record) => {
        const id = payloadId(record.proposedPayload.scopeChangeId);
        await this.markScope(
          record.tenantId,
          id,
          'approved',
          record.approverUserId ?? record.requesterUserId,
          'Approved in the Approval Center. The proposal was not edited.',
        );
        return { reference: id };
      },
    });
    this.approvals?.onDecision(async (actor, record) => {
      if (
        record.actionType !== 'delivery.scope_change' ||
        record.status !== 'rejected'
      )
        return;
      const id = payloadId(record.proposedPayload.scopeChangeId);
      await this.markScope(
        actor.tenantId,
        id,
        'rejected',
        actor.userId,
        record.rejectionReason ??
          'Rejected in the Approval Center. The proposal was not edited.',
      );
    });
  }

  async overview(tenantId: string) {
    return this.analytics(tenantId);
  }

  async analytics(tenantId: string) {
    const snap = await this.records.snapshot(tenantId);
    const now = Date.now();
    const overdue = snap.milestones.filter(
      (item) =>
        item.dueAt && item.dueAt.getTime() < now && item.status !== 'completed',
    );
    const durations = snap.deliveries
      .filter(
        (row) => row.status === 'completed' && row.startAt && row.completedAt,
      )
      .map((row) =>
        Math.round(
          (row.completedAt!.getTime() - row.startAt!.getTime()) /
            (24 * 60 * 60 * 1000),
        ),
      );
    return summarizeDeliveries({
      statuses: snap.deliveries.map((row) => row.status),
      overdueMilestones: overdue.length,
      completedMilestones: snap.milestones.filter(
        (item) => item.status === 'completed',
      ).length,
      openMilestones: snap.milestones.filter(
        (item) => item.status !== 'completed',
      ).length,
      risks: snap.risks.map((row) => row.severity),
      pendingOnboarding: snap.onboarding.filter(
        (item) => item.required && item.status === 'pending',
      ).length,
      awaitingInput: snap.deliveries.filter(
        (row) => row.status === 'awaiting_client_feedback',
      ).length,
      scopeOpen: snap.scope.filter((row) =>
        ['draft', 'submitted', 'under_review'].includes(row.status),
      ).length,
      durations,
    });
  }

  async list(tenantId: string, status?: string) {
    const [rows, snap] = await Promise.all([
      this.records.list(tenantId, status),
      this.records.snapshot(tenantId),
    ]);
    return rows.map((row) => {
      const milestones = snap.milestones.filter(
        (item) => item.deliveryId === row.delivery.id,
      );
      const levels = snap.risks
        .filter((item) => item.deliveryId === row.delivery.id)
        .map((item) => item.severity);
      return {
        ...this.present(row.delivery, row.companyName),
        progress: deliveryProgress(milestones),
        risk: topRiskLevel(levels),
      };
    });
  }

  async create(actor: Actor, proposalId: string) {
    const proposal = await this.records.proposal(actor.tenantId, proposalId);
    if (!proposal) throw new NotFoundException('Proposal was not found.');
    if (proposal.status !== 'accepted') {
      throw new BadRequestException(
        'A delivery can be opened only from an accepted proposal.',
      );
    }
    const existing = await this.records.byProposal(actor.tenantId, proposalId);
    if (existing) {
      const row = await this.records.delivery(actor.tenantId, existing.id);
      return this.present(existing, row?.companyName ?? proposal.companyName);
    }
    const created = await this.records.insertDelivery({
      tenantId: actor.tenantId,
      companyId: proposal.companyId,
      proposalId: proposal.id,
      prospectId: proposal.prospectId,
      title: proposal.title.slice(0, 180),
      scopeExcerpt: scopeExcerpt(
        proposal.title,
        proposal.requirements,
        proposal.content,
      ),
      status: 'awaiting_kickoff',
      createdBy: actor.userId,
    });
    if (!created) {
      const again = await this.records.byProposal(actor.tenantId, proposalId);
      if (!again)
        throw new BadRequestException('Delivery could not be stored.');
      return this.present(again, proposal.companyName);
    }
    await this.emit(
      actor,
      created.id,
      'delivery_created',
      'delivery_created',
      'Delivery opened from the accepted proposal.',
    );
    await this.records.audit({
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'delivery.create',
      entityId: created.id,
      description: `Opened delivery for proposal ${proposal.id}.`,
    });
    return this.present(created, proposal.companyName);
  }

  async detail(tenantId: string, id: string) {
    const row = await this.require(tenantId, id);
    const [
      onboarding,
      milestones,
      risks,
      scope,
      reviews,
      draft,
      events,
      companyTasks,
    ] = await Promise.all([
      this.records.onboarding(tenantId, id),
      this.records.milestones(tenantId, id),
      this.records.risks(tenantId, id),
      this.records.scopeChanges(tenantId, id),
      this.records.reviews(tenantId, id),
      this.records.draft(tenantId, id),
      this.records.events(tenantId, id),
      this.records.companyTasks(tenantId, row.delivery.companyId),
    ]);
    const linked = linkedTasks(milestones, companyTasks);
    return {
      delivery: {
        ...this.present(row.delivery, row.companyName),
        progress: deliveryProgress(milestones),
      },
      onboarding,
      milestones,
      tasks: linked,
      risks,
      scopeChanges: scope,
      reviews,
      draft,
      events,
      blockers: completionBlockers({
        milestones,
        onboarding,
        scopeChanges: scope,
        risks,
        tasks: linked,
      }),
      revenue: null,
      satisfaction: null,
    };
  }

  async update(
    actor: Actor,
    id: string,
    patch: {
      status?: DeliveryStatus;
      ownerId?: string | null;
      startAt?: string | null;
      expectedCompletionAt?: string | null;
      outcome?: string;
    },
  ) {
    const row = await this.require(actor.tenantId, id);
    const next: Record<string, unknown> = {};
    if (patch.ownerId) {
      if (!(await this.records.userInTenant(actor.tenantId, patch.ownerId))) {
        throw new BadRequestException(
          'Owner is not an active user in this tenant.',
        );
      }
      next.ownerId = patch.ownerId;
    }
    if (patch.startAt !== undefined)
      next.startAt = patch.startAt ? new Date(patch.startAt) : null;
    if (patch.expectedCompletionAt !== undefined) {
      next.expectedCompletionAt = patch.expectedCompletionAt
        ? new Date(patch.expectedCompletionAt)
        : null;
    }
    if (patch.status) {
      if (patch.status === 'completed') {
        throw new BadRequestException(
          'Use the completion action. Task completion does not close a delivery.',
        );
      }
      const from = row.delivery.status as DeliveryStatus;
      if (
        !DELIVERY_STATUSES.includes(patch.status) ||
        !canTransitionDelivery(from, patch.status)
      ) {
        throw new BadRequestException(
          `Cannot move from ${from} to ${patch.status}.`,
        );
      }
      if (patch.status === 'ready_for_completion') {
        const blockers = await this.blockers(actor.tenantId, row.delivery);
        if (blockers.length > 0) {
          throw new BadRequestException(blockers.join(' '));
        }
      }
      next.status = patch.status;
      if (patch.outcome) next.outcome = patch.outcome.trim().slice(0, 500);
    }
    const updated = await this.records.updateDelivery(actor.tenantId, id, next);
    if (!updated) throw new NotFoundException('Delivery was not found.');
    if (patch.status === 'onboarding') {
      await this.emit(
        actor,
        id,
        'delivery_onboarding_started',
        'delivery_onboarding_started',
        'Onboarding started.',
      );
    }
    if (patch.status === 'blocked') {
      await this.emit(
        actor,
        id,
        'delivery_blocked',
        'delivery_blocked',
        'Delivery marked blocked.',
      );
    }
    if (patch.status === 'awaiting_client_feedback') {
      await this.emit(
        actor,
        id,
        'delivery_client_input_required',
        'delivery_client_input_required',
        'Delivery is awaiting client feedback.',
      );
    }
    await this.records.audit({
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'delivery.update',
      entityId: id,
      description: patch.status
        ? `Status ${row.delivery.status} to ${patch.status}.`
        : 'Delivery fields updated.',
    });
    return this.present(updated, row.companyName);
  }

  async refreshOnboarding(actor: Actor, id: string) {
    const row = await this.require(actor.tenantId, id);
    const proposal = await this.records.proposal(
      actor.tenantId,
      row.delivery.proposalId,
    );
    if (!proposal) throw new NotFoundException('Proposal was not found.');
    const milestones = await this.records.milestones(actor.tenantId, id);
    const built = buildOnboarding({
      title: proposal.title,
      requirements: proposal.requirements,
      content: proposal.content,
      validUntil: proposal.validUntil,
      hasContact: await this.records.hasContact(
        actor.tenantId,
        row.delivery.companyId,
      ),
      hasKickoffTask: await this.records.hasKickoffTask(
        actor.tenantId,
        row.delivery.companyId,
      ),
      hasOwner: Boolean(row.delivery.ownerId),
      milestoneCount: milestones.length,
    });
    for (const item of built.items) {
      await this.records.insertOnboarding({
        tenantId: actor.tenantId,
        deliveryId: id,
        itemKey: item.itemKey,
        title: item.title,
        detail: item.detail,
        evidence: item.evidence,
        status: item.status,
        required: item.required,
        completedAt: item.status === 'completed' ? new Date() : null,
        updatedBy: actor.userId,
      });
    }
    return {
      items: await this.records.onboarding(actor.tenantId, id),
      gaps: built.gaps,
    };
  }

  async updateOnboarding(
    actor: Actor,
    deliveryId: string,
    itemId: string,
    status: 'pending' | 'completed' | 'not_applicable',
    note?: string,
  ) {
    await this.require(actor.tenantId, deliveryId);
    const items = await this.records.onboarding(actor.tenantId, deliveryId);
    const item = items.find((row) => row.id === itemId);
    if (!item) throw new NotFoundException('Onboarding item was not found.');
    const updated = await this.records.updateOnboarding(
      actor.tenantId,
      itemId,
      {
        status,
        detail: note ? note.trim().slice(0, 500) : item.detail,
        completedAt: status === 'pending' ? null : new Date(),
        updatedBy: actor.userId,
      },
    );
    if (item.itemKey === 'schedule_kickoff' && status === 'completed') {
      await this.emit(
        actor,
        deliveryId,
        'delivery_kickoff_completed',
        'delivery_kickoff_completed',
        'Kickoff checklist item was confirmed by a person.',
      );
    }
    return updated;
  }

  async generatePlan(actor: Actor, id: string) {
    const row = await this.require(actor.tenantId, id);
    const proposal = await this.records.proposal(
      actor.tenantId,
      row.delivery.proposalId,
    );
    if (!proposal) throw new NotFoundException('Proposal was not found.');
    const draft = draftDeliveryPlan({
      requirements: proposal.requirements,
      content: proposal.content,
      hasOwner: Boolean(row.delivery.ownerId),
    });
    await this.records.saveDraft(
      actor.tenantId,
      id,
      JSON.stringify(draft),
      draft.missing.join('\n'),
    );
    return draft;
  }

  async reviewPlan(actor: Actor, id: string) {
    await this.require(actor.tenantId, id);
    const stored = await this.records.draft(actor.tenantId, id);
    if (!stored)
      throw new BadRequestException('Generate a draft before confirming it.');
    const parsed = JSON.parse(stored.body) as ReturnType<
      typeof draftDeliveryPlan
    >;
    let created = 0;
    for (const item of parsed.milestones ?? []) {
      const rowInserted = await this.records.insertMilestone({
        tenantId: actor.tenantId,
        deliveryId: id,
        phase: item.phase.slice(0, 80),
        title: item.title.slice(0, 180),
        description: item.description.slice(0, 500),
        status: 'not_started',
        source: 'draft',
        clientVisible: false,
      });
      if (rowInserted) {
        created += 1;
        await this.emit(
          actor,
          id,
          `delivery_milestone_created:${rowInserted.id}`,
          'delivery_milestone_created',
          `Milestone stored from the confirmed draft.`,
        );
      }
    }
    await this.records.updateDelivery(actor.tenantId, id, {
      planConfirmedAt: new Date(),
    });
    await this.records.audit({
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'delivery.plan.confirm',
      entityId: id,
      description: `Confirmed ${created} milestone${created === 1 ? '' : 's'}. No task was created.`,
    });
    return { created, tasksCreated: 0, proposalChanged: false };
  }

  async milestones(tenantId: string, id: string) {
    await this.require(tenantId, id);
    return this.records.milestones(tenantId, id);
  }

  async createMilestone(
    actor: Actor,
    id: string,
    input: {
      phase: string;
      title: string;
      description: string;
      dueAt?: string;
      ownerId?: string;
    },
  ) {
    await this.require(actor.tenantId, id);
    if (
      input.ownerId &&
      !(await this.records.userInTenant(actor.tenantId, input.ownerId))
    ) {
      throw new BadRequestException(
        'Owner is not an active user in this tenant.',
      );
    }
    const created = await this.records.insertMilestone({
      tenantId: actor.tenantId,
      deliveryId: id,
      phase: input.phase.trim().slice(0, 80),
      title: input.title.trim().slice(0, 180),
      description: input.description.trim().slice(0, 500),
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      ownerId: input.ownerId ?? null,
      status: 'not_started',
      source: 'manager',
      clientVisible: false,
    });
    if (!created)
      throw new BadRequestException(
        'A milestone with this title is already stored.',
      );
    await this.emit(
      actor,
      id,
      `delivery_milestone_created:${created.id}`,
      'delivery_milestone_created',
      'Milestone created by a person.',
    );
    return created;
  }

  async updateMilestone(
    actor: Actor,
    deliveryId: string,
    milestoneId: string,
    patch: {
      status?: MilestoneStatus;
      notes?: string;
      evidence?: string;
      dueAt?: string | null;
    },
  ) {
    await this.require(actor.tenantId, deliveryId);
    const current = await this.records.milestone(actor.tenantId, milestoneId);
    if (!current || current.deliveryId !== deliveryId) {
      throw new NotFoundException('Milestone was not found.');
    }
    const next: Record<string, unknown> = {};
    if (patch.notes !== undefined) next.notes = patch.notes.slice(0, 500);
    if (patch.dueAt !== undefined)
      next.dueAt = patch.dueAt ? new Date(patch.dueAt) : null;
    if (patch.status) {
      const from = current.status as MilestoneStatus;
      if (!canTransitionMilestone(from, patch.status)) {
        throw new BadRequestException(
          `Cannot move a milestone from ${from} to ${patch.status}.`,
        );
      }
      if (
        patch.status === 'completed' &&
        (!patch.evidence || patch.evidence.trim().length < 3)
      ) {
        throw new BadRequestException(
          'Completion evidence of at least 3 characters is required.',
        );
      }
      next.status = patch.status;
      if (patch.evidence) next.evidence = patch.evidence.trim().slice(0, 500);
      if (patch.status === 'completed') next.completedAt = new Date();
    }
    const updated = await this.records.updateMilestone(
      actor.tenantId,
      milestoneId,
      next,
    );
    if (patch.status === 'completed') {
      await this.emit(
        actor,
        deliveryId,
        `delivery_milestone_completed:${milestoneId}`,
        'delivery_milestone_completed',
        'Milestone completed with stored evidence.',
      );
    }
    return updated;
  }

  async createMilestoneTask(
    actor: Actor,
    deliveryId: string,
    milestoneId: string,
  ) {
    const row = await this.require(actor.tenantId, deliveryId);
    const milestone = await this.records.milestone(actor.tenantId, milestoneId);
    if (!milestone || milestone.deliveryId !== deliveryId) {
      throw new NotFoundException('Milestone was not found.');
    }
    if (!this.tasks)
      throw new BadRequestException('Task service is not available.');
    const marker = deliveryTaskMarker(deliveryId, milestoneId);
    if (milestone.taskId) return { taskId: milestone.taskId, created: false };
    const existing = await this.records.taskForMarker(actor.tenantId, marker);
    if (existing) {
      await this.records.updateMilestone(actor.tenantId, milestoneId, {
        taskId: existing.id,
      });
      return { taskId: existing.id, created: false };
    }
    const task = await this.tasks.createTask(
      {
        title: milestone.title.slice(0, 180),
        description: `${milestone.description}\n${marker}`.slice(0, 2000),
        companyId: row.delivery.companyId,
        prospectId: row.delivery.prospectId ?? undefined,
        assignedTo: milestone.ownerId ?? undefined,
        dueAt: milestone.dueAt ? milestone.dueAt.toISOString() : undefined,
        priority: 'medium',
      },
      { tenantId: actor.tenantId, userId: actor.userId, role: actor.role },
    );
    await this.records.updateMilestone(actor.tenantId, milestoneId, {
      taskId: task.id,
    });
    return { taskId: task.id, created: true };
  }

  async risks(tenantId: string, id: string) {
    await this.require(tenantId, id);
    return this.records.risks(tenantId, id);
  }

  async refreshRisks(actor: Actor, id: string) {
    const row = await this.require(actor.tenantId, id);
    const [milestones, onboarding, scope, companyTasks] = await Promise.all([
      this.records.milestones(actor.tenantId, id),
      this.records.onboarding(actor.tenantId, id),
      this.records.scopeChanges(actor.tenantId, id),
      this.records.companyTasks(actor.tenantId, row.delivery.companyId),
    ]);
    const linked = linkedTasks(milestones, companyTasks);
    const found = assessDelivery({
      deliveryId: id,
      status: row.delivery.status,
      ownerId: row.delivery.ownerId,
      planConfirmed: Boolean(row.delivery.planConfirmedAt),
      now: new Date(),
      milestones,
      tasks: linked,
      onboarding,
      scopeChanges: scope,
    });
    for (const risk of found) {
      await this.records.upsertRisk({
        tenantId: actor.tenantId,
        deliveryId: id,
        signalKey: risk.signalKey,
        category: risk.category,
        severity: risk.severity,
        confidence: risk.confidence,
        description: risk.description,
        evidence: risk.evidence,
        milestoneId: risk.milestoneId,
        taskId: risk.taskId,
        status: 'open',
        suggestedAction: risk.suggestedAction,
      });
      if (risk.category === 'overdue_milestone' && risk.milestoneId) {
        await this.emit(
          actor,
          id,
          `delivery_milestone_overdue:${risk.milestoneId}`,
          'delivery_milestone_overdue',
          risk.description,
        );
      }
    }
    await this.records.resolveRisks(
      actor.tenantId,
      id,
      found.map((risk) => risk.signalKey),
    );
    if (this.exceptions) {
      await this.exceptions.recordDrafts(
        actor.tenantId,
        deliveryExceptions(row.delivery.companyId, found),
      );
    }
    return this.records.risks(actor.tenantId, id);
  }

  async scopeChanges(tenantId: string, id: string) {
    await this.require(tenantId, id);
    return this.records.scopeChanges(tenantId, id);
  }

  async detectScope(actor: Actor, id: string) {
    const row = await this.require(actor.tenantId, id);
    const [messages, tasks] = await Promise.all([
      this.records.companyMessages(actor.tenantId, row.delivery.companyId),
      this.records.companyTasks(actor.tenantId, row.delivery.companyId),
    ]);
    const mentions = scopeMentions([
      ...messages.map((item) => ({
        id: item.id,
        content: item.content,
        origin: 'message' as const,
      })),
      ...tasks.map((item) => ({
        id: item.id,
        content: `${item.title} ${item.description ?? ''}`,
        origin: 'task' as const,
      })),
    ]);
    const created: Array<{ id: string }> = [];
    for (const mention of mentions) {
      const signalKey = `${mention.origin}:${mention.sourceId}`;
      if (await this.records.scopeBySignal(actor.tenantId, signalKey)) continue;
      const rowInserted = await this.records.insertScope({
        tenantId: actor.tenantId,
        deliveryId: id,
        companyId: row.delivery.companyId,
        proposalId: row.delivery.proposalId,
        signalKey,
        description: mention.quote.slice(0, 800),
        origin: mention.origin,
        evidence: `Stored ${mention.origin} ${mention.sourceId} contains an explicit scope phrase.`,
        impactNote:
          'No time, price, or contractual date was calculated. The proposal was not changed.',
        status: 'draft',
      });
      if (rowInserted) created.push(rowInserted);
    }
    return {
      created: created.length,
      changes: await this.records.scopeChanges(actor.tenantId, id),
    };
  }

  async createScope(
    actor: Actor,
    id: string,
    description: string,
    impactNote: string,
  ) {
    const row = await this.require(actor.tenantId, id);
    if (MONEY.test(description) || MONEY.test(impactNote)) {
      throw new BadRequestException(
        'A scope note cannot include a price, discount, or percent.',
      );
    }
    return this.records.insertScope({
      tenantId: actor.tenantId,
      deliveryId: id,
      companyId: row.delivery.companyId,
      proposalId: row.delivery.proposalId,
      description: description.trim().slice(0, 800),
      origin: 'user',
      evidence:
        'Entered by an authorized user. This is not inferred from a message.',
      impactNote: impactNote.trim().slice(0, 500),
      status: 'draft',
      ownerId: actor.userId,
    });
  }

  async recordExternalScope(
    tenantId: string,
    actorUserId: string | null,
    deliveryId: string,
    companyId: string,
    description: string,
  ) {
    const row = await this.require(tenantId, deliveryId);
    if (row.delivery.companyId !== companyId) {
      throw new NotFoundException('Delivery was not found.');
    }
    if (MONEY.test(description)) {
      throw new BadRequestException(
        'A scope note cannot include a price, discount, or percent.',
      );
    }
    return this.records.insertScope({
      tenantId,
      deliveryId,
      companyId,
      proposalId: row.delivery.proposalId,
      description: description.trim().slice(0, 800),
      origin: 'client',
      evidence:
        'Submitted from the client portal. The proposal was not changed.',
      impactNote:
        'No price, date, or contractual scope was applied. Internal review is required.',
      status: 'draft',
      ownerId: actorUserId,
    });
  }

  async submitScope(actor: Actor, deliveryId: string, changeId: string) {
    const change = await this.requireScope(
      actor.tenantId,
      deliveryId,
      changeId,
    );
    if (change.status !== 'draft')
      throw new BadRequestException('Only a draft can be submitted.');
    if (!this.approvals)
      throw new BadRequestException('Approval Center is not available.');
    const proposed = await this.approvals.propose({
      tenantId: actor.tenantId,
      userId: actor.userId,
      role: actor.role,
      actionType: 'delivery.scope_change',
      title: 'Review a delivery scope change',
      description: change.description.slice(0, 500),
      targetEntityType: 'client_scope_change',
      targetEntityId: change.id,
      payload: { scopeChangeId: change.id, deliveryId },
    });
    if (!proposed.required || !proposed.approval) {
      throw new BadRequestException(
        'Scope changes require Approval Center. Nothing was applied.',
      );
    }
    const updated = await this.records.updateScope(actor.tenantId, changeId, {
      status: 'under_review',
      approvalId: proposed.approval.id,
    });
    await this.emit(
      actor,
      deliveryId,
      `delivery_scope_submitted:${changeId}`,
      'delivery_scope_submitted',
      'Scope change submitted for approval. The proposal was not edited.',
    );
    return updated;
  }

  async decideScope(
    actor: Actor,
    deliveryId: string,
    changeId: string,
    decision: 'approved' | 'rejected' | 'deferred',
    note: string,
  ) {
    const change = await this.requireScope(
      actor.tenantId,
      deliveryId,
      changeId,
    );
    if (
      !['under_review', 'submitted', 'draft'].includes(change.status) &&
      decision !== 'approved'
    ) {
      throw new BadRequestException('This scope change is already decided.');
    }
    if (decision === 'deferred') {
      return this.records.updateScope(actor.tenantId, changeId, {
        status: 'deferred',
        decisionNote: note.slice(0, 500),
        decidedBy: actor.userId,
        resolvedAt: new Date(),
      });
    }
    if (!change.approvalId || !this.approvals) {
      throw new BadRequestException(
        'Submit the scope change to the Approval Center first.',
      );
    }
    if (decision === 'approved') {
      await this.approvals.approve(actor, change.approvalId);
    } else {
      await this.approvals.reject(actor, change.approvalId, note);
    }
    return this.records.scopeChange(actor.tenantId, changeId);
  }

  async draft(
    actor: Actor,
    id: string,
    kind: Parameters<typeof deliveryDraft>[1],
  ) {
    const row = await this.require(actor.tenantId, id);
    const draft = deliveryDraft(row.companyName, kind);
    const accepted = acceptDraftText(draft.body, {
      companyName: row.companyName,
    });
    return {
      ...draft,
      body: accepted.ok ? accepted.text : deliveryDraft('there', kind).body,
      sent: false as const,
    };
  }

  async addReview(
    actor: Actor,
    id: string,
    input: { kind: string; body: string; resolutionStatus?: string },
  ) {
    await this.require(actor.tenantId, id);
    if (MONEY.test(input.body)) {
      throw new BadRequestException(
        'A review cannot include a price or a satisfaction score.',
      );
    }
    return this.records.insertReview({
      tenantId: actor.tenantId,
      deliveryId: id,
      kind: input.kind.slice(0, 40),
      body: input.body.trim().slice(0, 800),
      resolutionStatus: input.resolutionStatus?.slice(0, 30) ?? null,
      createdBy: actor.userId,
    });
  }

  async complete(actor: Actor, id: string, outcome: string) {
    const row = await this.require(actor.tenantId, id);
    if (row.delivery.status !== 'ready_for_completion') {
      throw new BadRequestException(
        'Move the delivery to ready for completion before closing it.',
      );
    }
    if (!outcome || outcome.trim().length < 3) {
      throw new BadRequestException(
        'Record an outcome of at least 3 characters.',
      );
    }
    const blockers = await this.blockers(actor.tenantId, row.delivery);
    if (blockers.length > 0) throw new BadRequestException(blockers.join(' '));
    const updated = await this.records.updateDelivery(actor.tenantId, id, {
      status: 'completed',
      outcome: outcome.trim().slice(0, 500),
      completedAt: new Date(),
    });
    await this.emit(
      actor,
      id,
      'delivery_completed',
      'delivery_completed',
      outcome.trim().slice(0, 400),
    );
    await this.records.audit({
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'delivery.complete',
      entityId: id,
      description:
        'Delivery completed by an authorized user after blocker checks.',
    });
    return this.present(updated, row.companyName);
  }

  async ask(tenantId: string, question: string) {
    const snap = await this.records.snapshot(tenantId);
    const now = Date.now();
    const names = new Map<string, string>();
    const listed = await this.records.list(tenantId);
    for (const row of listed) names.set(row.delivery.id, row.companyName);
    return {
      ...answerDeliveryQuestion(question, {
        deliveries: snap.deliveries.map((row) => ({
          id: row.id,
          title: row.title,
          status: row.status,
          companyName: names.get(row.id) ?? '',
        })),
        overdue: snap.milestones
          .filter(
            (item) =>
              item.dueAt &&
              item.dueAt.getTime() < now &&
              item.status !== 'completed',
          )
          .map((item) => ({
            id: item.id,
            title: item.title,
            deliveryId: item.deliveryId,
          })),
        blocked: snap.deliveries
          .filter((row) => row.status === 'blocked')
          .map((row) => ({ id: row.id, title: row.title })),
        pendingInput: snap.deliveries
          .filter((row) => row.status === 'awaiting_client_feedback')
          .map((row) => ({ id: row.id, title: row.title })),
        scopeOpen: snap.scope
          .filter((row) =>
            ['draft', 'submitted', 'under_review'].includes(row.status),
          )
          .map((row) => ({ id: row.id, description: row.description })),
        missingOnboarding: snap.onboarding
          .filter((item) => item.required && item.status === 'pending')
          .map((item) => ({
            deliveryId: item.deliveryId,
            itemKey: item.itemKey,
          })),
      }),
      modelCalled: false as const,
    };
  }

  private async markScope(
    tenantId: string,
    id: string,
    status: 'approved' | 'rejected',
    userId: string | null,
    note: string,
  ) {
    const current = await this.records.scopeChange(tenantId, id);
    if (!current || current.status === status) return;
    await this.records.updateScope(tenantId, id, {
      status,
      decisionNote: note.slice(0, 500),
      decidedBy: userId,
      resolvedAt: new Date(),
    });
    const trigger =
      status === 'approved'
        ? 'delivery_scope_approved'
        : 'delivery_scope_rejected';
    if (userId) {
      await this.emit(
        { tenantId, userId },
        current.deliveryId,
        `${trigger}:${id}`,
        trigger,
        note,
      );
    }
  }

  private async blockers(
    tenantId: string,
    delivery: { id: string; companyId: string },
  ) {
    const [milestones, onboarding, scope, risks, companyTasks] =
      await Promise.all([
        this.records.milestones(tenantId, delivery.id),
        this.records.onboarding(tenantId, delivery.id),
        this.records.scopeChanges(tenantId, delivery.id),
        this.records.risks(tenantId, delivery.id),
        this.records.companyTasks(tenantId, delivery.companyId),
      ]);
    return completionBlockers({
      milestones,
      onboarding,
      scopeChanges: scope,
      risks,
      tasks: linkedTasks(milestones, companyTasks),
    });
  }

  private async emit(
    actor: { tenantId: string; userId: string },
    deliveryId: string,
    eventType: string,
    trigger: string,
    note: string,
  ) {
    if (await this.records.hasEvent(actor.tenantId, deliveryId, eventType))
      return;
    await this.records.addEvent({
      tenantId: actor.tenantId,
      deliveryId,
      eventType,
      note: note.slice(0, 400),
      actorId: actor.userId,
    });
    if (!this.workflows) return;
    try {
      const result = await this.workflows.dispatchEvent(
        actor.tenantId,
        trigger,
        eventType,
      );
      if ((result?.failed ?? 0) > 0) {
        await this.exceptions?.recordDrafts(actor.tenantId, [
          workflowFailure(deliveryId, trigger),
        ]);
      }
    } catch {
      await this.exceptions?.recordDrafts(actor.tenantId, [
        workflowFailure(deliveryId, trigger),
      ]);
    }
  }

  private async require(tenantId: string, id: string) {
    const row = await this.records.delivery(tenantId, id);
    if (!row) throw new NotFoundException('Delivery was not found.');
    return row;
  }

  private async requireScope(tenantId: string, deliveryId: string, id: string) {
    const row = await this.records.scopeChange(tenantId, id);
    if (!row || row.deliveryId !== deliveryId) {
      throw new NotFoundException('Scope change was not found.');
    }
    return row;
  }

  private present(
    delivery: {
      id: string;
      companyId: string;
      proposalId: string;
      status: string;
      title: string;
      ownerId: string | null;
      startAt: Date | null;
      expectedCompletionAt: Date | null;
      completedAt: Date | null;
      scopeExcerpt: string;
      outcome: string | null;
      planConfirmedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
    },
    companyName: string,
  ) {
    return {
      ...delivery,
      companyName,
      revenue: null,
      profit: null,
      satisfaction: null,
      proposalPriceUsedAsRevenue: false,
    };
  }
}

function payloadId(value: unknown) {
  return typeof value === 'string' ? value : '';
}

function scopeExcerpt(
  title: string,
  requirements: string | null,
  content: string | null,
) {
  const body = (requirements || content || '').trim();
  if (!body || MONEY.test(body))
    return `Proposal title: ${title}`.slice(0, 800);
  return body.slice(0, 800);
}

function linkedTasks<T extends { id: string }>(
  milestones: Array<{ taskId: string | null }>,
  tasks: T[],
) {
  const ids = new Set(
    milestones
      .map((item) => item.taskId)
      .filter((id): id is string => Boolean(id)),
  );
  return tasks.filter((task) => ids.has(task.id));
}

function workflowFailure(deliveryId: string, trigger: string) {
  return {
    exceptionKey: `delivery:workflow:${deliveryId}:${trigger}`,
    category: 'workflow' as const,
    severity: 'high' as const,
    title: 'Delivery workflow did not finish',
    description: `Trigger ${trigger} reported a failure. The delivery record was still saved.`,
    sourceType: 'client_delivery',
    sourceId: deliveryId,
    recommendedAction:
      'Open the workflow execution and review the failed step.',
    recommendedActionType: 'review_workflow',
    metadata: { trigger },
  };
}
