import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '../../database/database.module';
import type { DrizzleDb } from '../../database/database.service';
import {
  auditLogs,
  clientDeliveries,
  clientDeliveryEvents,
  clientDeliveryMilestones,
  clientDeliveryPlanDrafts,
  clientDeliveryReviews,
  clientDeliveryRisks,
  clientOnboardingItems,
  clientScopeChanges,
  companies,
  conversations,
  leads,
  messages,
  proposals,
  prospects,
  tasks,
  users,
} from '../../database/drizzle/schema';

function uniqueViolation(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

@Injectable()
export class ClientDeliveryRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async proposal(tenantId: string, proposalId: string) {
    const [row] = await this.db
      .select({
        id: proposals.id,
        status: proposals.status,
        title: proposals.title,
        requirements: proposals.requirements,
        content: proposals.content,
        validUntil: proposals.validUntil,
        companyId: prospects.companyId,
        prospectId: prospects.id,
        leadId: prospects.leadId,
        companyName: companies.name,
      })
      .from(proposals)
      .innerJoin(prospects, eq(proposals.prospectId, prospects.id))
      .innerJoin(companies, eq(prospects.companyId, companies.id))
      .where(
        and(eq(proposals.tenantId, tenantId), eq(proposals.id, proposalId)),
      )
      .limit(1);
    return row ?? null;
  }

  async byProposal(tenantId: string, proposalId: string) {
    const [row] = await this.db
      .select()
      .from(clientDeliveries)
      .where(
        and(
          eq(clientDeliveries.tenantId, tenantId),
          eq(clientDeliveries.proposalId, proposalId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async insertDelivery(values: typeof clientDeliveries.$inferInsert) {
    try {
      const [row] = await this.db
        .insert(clientDeliveries)
        .values(values)
        .returning();
      return row ?? null;
    } catch (error) {
      if (uniqueViolation(error)) return null;
      throw error;
    }
  }

  async updateDelivery(
    tenantId: string,
    id: string,
    patch: Partial<typeof clientDeliveries.$inferInsert>,
  ) {
    const [row] = await this.db
      .update(clientDeliveries)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          eq(clientDeliveries.tenantId, tenantId),
          eq(clientDeliveries.id, id),
        ),
      )
      .returning();
    return row ?? null;
  }

  async delivery(tenantId: string, id: string) {
    const [row] = await this.db
      .select({ delivery: clientDeliveries, companyName: companies.name })
      .from(clientDeliveries)
      .innerJoin(companies, eq(clientDeliveries.companyId, companies.id))
      .where(
        and(
          eq(clientDeliveries.tenantId, tenantId),
          eq(clientDeliveries.id, id),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async list(tenantId: string, status?: string) {
    const filters = [eq(clientDeliveries.tenantId, tenantId)];
    if (status) filters.push(eq(clientDeliveries.status, status));
    return this.db
      .select({ delivery: clientDeliveries, companyName: companies.name })
      .from(clientDeliveries)
      .innerJoin(companies, eq(clientDeliveries.companyId, companies.id))
      .where(and(...filters))
      .orderBy(desc(clientDeliveries.updatedAt))
      .limit(50);
  }

  async addEvent(input: {
    tenantId: string;
    deliveryId: string;
    eventType: string;
    note: string;
    actorId?: string | null;
  }) {
    await this.db.insert(clientDeliveryEvents).values({
      tenantId: input.tenantId,
      deliveryId: input.deliveryId,
      eventType: input.eventType.slice(0, 80),
      note: input.note.slice(0, 400),
      actorId: input.actorId ?? null,
    });
  }

  async hasEvent(tenantId: string, deliveryId: string, eventType: string) {
    const [row] = await this.db
      .select({ id: clientDeliveryEvents.id })
      .from(clientDeliveryEvents)
      .where(
        and(
          eq(clientDeliveryEvents.tenantId, tenantId),
          eq(clientDeliveryEvents.deliveryId, deliveryId),
          eq(clientDeliveryEvents.eventType, eventType),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async events(tenantId: string, deliveryId: string) {
    return this.db
      .select()
      .from(clientDeliveryEvents)
      .where(
        and(
          eq(clientDeliveryEvents.tenantId, tenantId),
          eq(clientDeliveryEvents.deliveryId, deliveryId),
        ),
      )
      .orderBy(desc(clientDeliveryEvents.createdAt))
      .limit(100);
  }

  async onboarding(tenantId: string, deliveryId: string) {
    return this.db
      .select()
      .from(clientOnboardingItems)
      .where(
        and(
          eq(clientOnboardingItems.tenantId, tenantId),
          eq(clientOnboardingItems.deliveryId, deliveryId),
        ),
      );
  }

  async insertOnboarding(values: typeof clientOnboardingItems.$inferInsert) {
    try {
      const [row] = await this.db
        .insert(clientOnboardingItems)
        .values(values)
        .returning();
      return row ?? null;
    } catch (error) {
      if (uniqueViolation(error)) return null;
      throw error;
    }
  }

  async updateOnboarding(
    tenantId: string,
    id: string,
    patch: Partial<typeof clientOnboardingItems.$inferInsert>,
  ) {
    const [row] = await this.db
      .update(clientOnboardingItems)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          eq(clientOnboardingItems.tenantId, tenantId),
          eq(clientOnboardingItems.id, id),
        ),
      )
      .returning();
    return row ?? null;
  }

  async milestones(tenantId: string, deliveryId: string) {
    return this.db
      .select()
      .from(clientDeliveryMilestones)
      .where(
        and(
          eq(clientDeliveryMilestones.tenantId, tenantId),
          eq(clientDeliveryMilestones.deliveryId, deliveryId),
        ),
      );
  }

  async milestone(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(clientDeliveryMilestones)
      .where(
        and(
          eq(clientDeliveryMilestones.tenantId, tenantId),
          eq(clientDeliveryMilestones.id, id),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async insertMilestone(values: typeof clientDeliveryMilestones.$inferInsert) {
    try {
      const [row] = await this.db
        .insert(clientDeliveryMilestones)
        .values(values)
        .returning();
      return row ?? null;
    } catch (error) {
      if (uniqueViolation(error)) return null;
      throw error;
    }
  }

  async updateMilestone(
    tenantId: string,
    id: string,
    patch: Partial<typeof clientDeliveryMilestones.$inferInsert>,
  ) {
    const [row] = await this.db
      .update(clientDeliveryMilestones)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          eq(clientDeliveryMilestones.tenantId, tenantId),
          eq(clientDeliveryMilestones.id, id),
        ),
      )
      .returning();
    return row ?? null;
  }

  async saveDraft(
    tenantId: string,
    deliveryId: string,
    body: string,
    missing: string,
  ) {
    const existing = await this.draft(tenantId, deliveryId);
    if (existing) {
      const [row] = await this.db
        .update(clientDeliveryPlanDrafts)
        .set({ body, missing, updatedAt: new Date() })
        .where(eq(clientDeliveryPlanDrafts.id, existing.id))
        .returning();
      return row ?? existing;
    }
    const [row] = await this.db
      .insert(clientDeliveryPlanDrafts)
      .values({ tenantId, deliveryId, body, missing })
      .returning();
    return row ?? null;
  }

  async draft(tenantId: string, deliveryId: string) {
    const [row] = await this.db
      .select()
      .from(clientDeliveryPlanDrafts)
      .where(
        and(
          eq(clientDeliveryPlanDrafts.tenantId, tenantId),
          eq(clientDeliveryPlanDrafts.deliveryId, deliveryId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async risks(tenantId: string, deliveryId: string) {
    return this.db
      .select()
      .from(clientDeliveryRisks)
      .where(
        and(
          eq(clientDeliveryRisks.tenantId, tenantId),
          eq(clientDeliveryRisks.deliveryId, deliveryId),
        ),
      );
  }

  async upsertRisk(values: typeof clientDeliveryRisks.$inferInsert) {
    try {
      const [row] = await this.db
        .insert(clientDeliveryRisks)
        .values(values)
        .returning();
      return row ?? null;
    } catch (error) {
      if (!uniqueViolation(error)) throw error;
      const [row] = await this.db
        .update(clientDeliveryRisks)
        .set({
          severity: values.severity,
          confidence: values.confidence,
          description: values.description,
          evidence: values.evidence,
          status: 'open',
          suggestedAction: values.suggestedAction,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(clientDeliveryRisks.tenantId, values.tenantId),
            eq(clientDeliveryRisks.signalKey, values.signalKey),
          ),
        )
        .returning();
      return row ?? null;
    }
  }

  async resolveRisks(tenantId: string, deliveryId: string, openKeys: string[]) {
    const rows = await this.risks(tenantId, deliveryId);
    for (const row of rows) {
      if (row.status === 'open' && !openKeys.includes(row.signalKey)) {
        await this.db
          .update(clientDeliveryRisks)
          .set({
            status: 'resolved',
            updatedAt: new Date(),
            suggestedAction: 'The stored condition is no longer present.',
          })
          .where(eq(clientDeliveryRisks.id, row.id));
      }
    }
  }

  async scopeChanges(tenantId: string, deliveryId: string) {
    return this.db
      .select()
      .from(clientScopeChanges)
      .where(
        and(
          eq(clientScopeChanges.tenantId, tenantId),
          eq(clientScopeChanges.deliveryId, deliveryId),
        ),
      )
      .orderBy(desc(clientScopeChanges.createdAt));
  }

  async scopeChange(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(clientScopeChanges)
      .where(
        and(
          eq(clientScopeChanges.tenantId, tenantId),
          eq(clientScopeChanges.id, id),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async scopeBySignal(tenantId: string, signalKey: string) {
    const [row] = await this.db
      .select()
      .from(clientScopeChanges)
      .where(
        and(
          eq(clientScopeChanges.tenantId, tenantId),
          eq(clientScopeChanges.signalKey, signalKey),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async insertScope(values: typeof clientScopeChanges.$inferInsert) {
    try {
      const [row] = await this.db
        .insert(clientScopeChanges)
        .values(values)
        .returning();
      return row ?? null;
    } catch (error) {
      if (uniqueViolation(error)) return null;
      throw error;
    }
  }

  async updateScope(
    tenantId: string,
    id: string,
    patch: Partial<typeof clientScopeChanges.$inferInsert>,
  ) {
    const [row] = await this.db
      .update(clientScopeChanges)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(
          eq(clientScopeChanges.tenantId, tenantId),
          eq(clientScopeChanges.id, id),
        ),
      )
      .returning();
    return row ?? null;
  }

  async reviews(tenantId: string, deliveryId: string) {
    return this.db
      .select()
      .from(clientDeliveryReviews)
      .where(
        and(
          eq(clientDeliveryReviews.tenantId, tenantId),
          eq(clientDeliveryReviews.deliveryId, deliveryId),
        ),
      )
      .orderBy(desc(clientDeliveryReviews.createdAt));
  }

  async insertReview(values: typeof clientDeliveryReviews.$inferInsert) {
    const [row] = await this.db
      .insert(clientDeliveryReviews)
      .values(values)
      .returning();
    return row ?? null;
  }

  async userInTenant(tenantId: string, userId: string) {
    const [row] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.tenantId, tenantId),
          eq(users.id, userId),
          eq(users.isActive, true),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async hasContact(tenantId: string, companyId: string) {
    const [row] = await this.db
      .select({ id: leads.id })
      .from(leads)
      .where(
        and(
          eq(leads.tenantId, tenantId),
          eq(leads.companyId, companyId),
          sql`(${leads.email} is not null or ${leads.phone} is not null)`,
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async hasKickoffTask(tenantId: string, companyId: string) {
    const [row] = await this.db
      .select({ id: tasks.id })
      .from(tasks)
      .where(
        and(
          eq(tasks.tenantId, tenantId),
          eq(tasks.companyId, companyId),
          sql`${tasks.status} <> 'cancelled'`,
          sql`(${tasks.title} ilike '%kickoff%' or coalesce(${tasks.description}, '') ilike '%kickoff%')`,
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async companyTasks(tenantId: string, companyId: string) {
    return this.db
      .select({
        id: tasks.id,
        title: tasks.title,
        description: tasks.description,
        status: tasks.status,
        dueAt: tasks.dueAt,
        assignedTo: tasks.assignedTo,
      })
      .from(tasks)
      .where(and(eq(tasks.tenantId, tenantId), eq(tasks.companyId, companyId)))
      .limit(100);
  }

  async companyMessages(tenantId: string, companyId: string) {
    return this.db
      .select({
        id: messages.id,
        content: messages.content,
        direction: messages.direction,
      })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(
        and(
          eq(messages.tenantId, tenantId),
          eq(conversations.companyId, companyId),
        ),
      )
      .orderBy(desc(messages.createdAt))
      .limit(100);
  }

  async taskForMarker(tenantId: string, marker: string) {
    const [row] = await this.db
      .select({ id: tasks.id })
      .from(tasks)
      .where(
        and(
          eq(tasks.tenantId, tenantId),
          sql`${tasks.description} like ${'%' + marker + '%'}`,
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async snapshot(tenantId: string) {
    const deliveries = await this.db
      .select()
      .from(clientDeliveries)
      .where(eq(clientDeliveries.tenantId, tenantId))
      .limit(200);
    const ids = deliveries.map((row) => row.id);
    if (ids.length === 0) {
      return {
        deliveries,
        milestones: [],
        risks: [],
        onboarding: [],
        scope: [],
      };
    }
    const [milestones, risks, onboarding, scope] = await Promise.all([
      this.db
        .select()
        .from(clientDeliveryMilestones)
        .where(
          and(
            eq(clientDeliveryMilestones.tenantId, tenantId),
            inArray(clientDeliveryMilestones.deliveryId, ids),
          ),
        ),
      this.db
        .select()
        .from(clientDeliveryRisks)
        .where(
          and(
            eq(clientDeliveryRisks.tenantId, tenantId),
            eq(clientDeliveryRisks.status, 'open'),
          ),
        ),
      this.db
        .select()
        .from(clientOnboardingItems)
        .where(
          and(
            eq(clientOnboardingItems.tenantId, tenantId),
            inArray(clientOnboardingItems.deliveryId, ids),
          ),
        ),
      this.db
        .select()
        .from(clientScopeChanges)
        .where(
          and(
            eq(clientScopeChanges.tenantId, tenantId),
            inArray(clientScopeChanges.deliveryId, ids),
          ),
        ),
    ]);
    return { deliveries, milestones, risks, onboarding, scope };
  }

  async audit(input: {
    tenantId: string;
    userId: string;
    action: string;
    entityId?: string | null;
    description: string;
  }) {
    await this.db.insert(auditLogs).values({
      tenantId: input.tenantId,
      userId: input.userId,
      action: input.action,
      entityType: 'client_delivery',
      entityId: input.entityId ?? null,
      description: input.description.slice(0, 500),
    });
  }
}
