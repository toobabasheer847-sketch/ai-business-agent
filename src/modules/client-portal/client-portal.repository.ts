import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '../../database/database.module';
import type { DrizzleDb } from '../../database/database.service';
import {
  auditLogs,
  clientDeliveries,
  clientDeliveryMilestones,
  companies,
  leads,
  portalClients,
  portalDeliveryShares,
  portalEvents,
  portalFiles,
  portalInvitations,
  portalRequests,
  portalReviews,
  portalSessions,
  portalUpdates,
} from '../../database/drizzle/schema';

function countValue(value: unknown) {
  return Number(value ?? 0);
}

@Injectable()
export class ClientPortalRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  company(tenantId: string, companyId: string) {
    return this.db
      .select({ id: companies.id, name: companies.name })
      .from(companies)
      .where(and(eq(companies.tenantId, tenantId), eq(companies.id, companyId)))
      .then((rows) => rows[0] ?? null);
  }

  lead(tenantId: string, leadId: string) {
    return this.db
      .select({
        id: leads.id,
        companyId: leads.companyId,
        email: leads.email,
      })
      .from(leads)
      .where(and(eq(leads.tenantId, tenantId), eq(leads.id, leadId)))
      .then((rows) => rows[0] ?? null);
  }

  clientByEmail(tenantId: string, email: string) {
    return this.db
      .select()
      .from(portalClients)
      .where(
        and(
          eq(portalClients.tenantId, tenantId),
          eq(portalClients.email, email),
        ),
      )
      .then((rows) => rows[0] ?? null);
  }

  client(tenantId: string, id: string) {
    return this.db
      .select()
      .from(portalClients)
      .where(
        and(eq(portalClients.tenantId, tenantId), eq(portalClients.id, id)),
      )
      .then((rows) => rows[0] ?? null);
  }

  clients(tenantId: string) {
    return this.db
      .select({
        id: portalClients.id,
        companyId: portalClients.companyId,
        companyName: companies.name,
        email: portalClients.email,
        status: portalClients.status,
        leadId: portalClients.leadId,
        createdAt: portalClients.createdAt,
      })
      .from(portalClients)
      .innerJoin(companies, eq(companies.id, portalClients.companyId))
      .where(eq(portalClients.tenantId, tenantId))
      .orderBy(desc(portalClients.createdAt));
  }

  insertClient(input: typeof portalClients.$inferInsert) {
    return this.db
      .insert(portalClients)
      .values(input)
      .returning()
      .then((rows) => rows[0]);
  }

  setClientStatus(tenantId: string, id: string, status: string) {
    return this.db
      .update(portalClients)
      .set({ status, updatedAt: new Date() })
      .where(
        and(eq(portalClients.tenantId, tenantId), eq(portalClients.id, id)),
      )
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  insertInvitation(input: typeof portalInvitations.$inferInsert) {
    return this.db
      .insert(portalInvitations)
      .values(input)
      .returning()
      .then((rows) => rows[0]);
  }

  invitation(tenantId: string, id: string) {
    return this.db
      .select()
      .from(portalInvitations)
      .where(
        and(
          eq(portalInvitations.tenantId, tenantId),
          eq(portalInvitations.id, id),
        ),
      )
      .then((rows) => rows[0] ?? null);
  }

  consumeInvitation(hash: string, now: Date) {
    return this.db
      .update(portalInvitations)
      .set({ usedAt: now })
      .where(
        and(
          eq(portalInvitations.tokenHash, hash),
          isNull(portalInvitations.usedAt),
          isNull(portalInvitations.revokedAt),
          gt(portalInvitations.expiresAt, now),
        ),
      )
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  revokeOpenInvitations(tenantId: string, clientId: string, now: Date) {
    return this.db
      .update(portalInvitations)
      .set({ revokedAt: now })
      .where(
        and(
          eq(portalInvitations.tenantId, tenantId),
          eq(portalInvitations.clientId, clientId),
          isNull(portalInvitations.usedAt),
          isNull(portalInvitations.revokedAt),
        ),
      );
  }

  insertSession(input: typeof portalSessions.$inferInsert) {
    return this.db
      .insert(portalSessions)
      .values(input)
      .returning()
      .then((rows) => rows[0]);
  }

  sessionByHash(hash: string, now: Date) {
    return this.db
      .select({
        clientId: portalClients.id,
        tenantId: portalClients.tenantId,
        companyId: portalClients.companyId,
        email: portalClients.email,
        companyName: companies.name,
        expiresAt: portalSessions.expiresAt,
      })
      .from(portalSessions)
      .innerJoin(portalClients, eq(portalClients.id, portalSessions.clientId))
      .innerJoin(companies, eq(companies.id, portalClients.companyId))
      .where(
        and(
          eq(portalSessions.tokenHash, hash),
          isNull(portalSessions.revokedAt),
          gt(portalSessions.expiresAt, now),
          eq(portalClients.status, 'active'),
        ),
      )
      .then((rows) => rows[0] ?? null);
  }

  revokeSessions(tenantId: string, clientId: string, now: Date) {
    return this.db
      .update(portalSessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(portalSessions.tenantId, tenantId),
          eq(portalSessions.clientId, clientId),
          isNull(portalSessions.revokedAt),
        ),
      );
  }

  revokeSessionHash(hash: string, now: Date) {
    return this.db
      .update(portalSessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(portalSessions.tokenHash, hash),
          isNull(portalSessions.revokedAt),
        ),
      );
  }

  delivery(tenantId: string, id: string) {
    return this.db
      .select({
        id: clientDeliveries.id,
        companyId: clientDeliveries.companyId,
        title: clientDeliveries.title,
        status: clientDeliveries.status,
      })
      .from(clientDeliveries)
      .where(
        and(
          eq(clientDeliveries.tenantId, tenantId),
          eq(clientDeliveries.id, id),
        ),
      )
      .then((rows) => rows[0] ?? null);
  }

  share(tenantId: string, deliveryId: string) {
    return this.db
      .select()
      .from(portalDeliveryShares)
      .where(
        and(
          eq(portalDeliveryShares.tenantId, tenantId),
          eq(portalDeliveryShares.deliveryId, deliveryId),
        ),
      )
      .then((rows) => rows[0] ?? null);
  }

  sharesForCompany(tenantId: string, companyId: string) {
    return this.db
      .select({
        deliveryId: portalDeliveryShares.deliveryId,
        title: clientDeliveries.title,
        status: clientDeliveries.status,
      })
      .from(portalDeliveryShares)
      .innerJoin(
        clientDeliveries,
        eq(clientDeliveries.id, portalDeliveryShares.deliveryId),
      )
      .where(
        and(
          eq(portalDeliveryShares.tenantId, tenantId),
          eq(portalDeliveryShares.companyId, companyId),
        ),
      );
  }

  insertShare(input: typeof portalDeliveryShares.$inferInsert) {
    return this.db
      .insert(portalDeliveryShares)
      .values(input)
      .onConflictDoNothing({
        target: [
          portalDeliveryShares.tenantId,
          portalDeliveryShares.deliveryId,
        ],
      })
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  visibleMilestones(tenantId: string, deliveryId: string) {
    return this.db
      .select({
        id: clientDeliveryMilestones.id,
        title: clientDeliveryMilestones.title,
        status: clientDeliveryMilestones.status,
        dueAt: clientDeliveryMilestones.dueAt,
        evidence: clientDeliveryMilestones.evidence,
      })
      .from(clientDeliveryMilestones)
      .where(
        and(
          eq(clientDeliveryMilestones.tenantId, tenantId),
          eq(clientDeliveryMilestones.deliveryId, deliveryId),
          eq(clientDeliveryMilestones.clientVisible, true),
        ),
      );
  }

  milestone(tenantId: string, id: string) {
    return this.db
      .select({
        id: clientDeliveryMilestones.id,
        deliveryId: clientDeliveryMilestones.deliveryId,
      })
      .from(clientDeliveryMilestones)
      .where(
        and(
          eq(clientDeliveryMilestones.tenantId, tenantId),
          eq(clientDeliveryMilestones.id, id),
        ),
      )
      .then((rows) => rows[0] ?? null);
  }

  setMilestoneVisible(tenantId: string, id: string, clientVisible: boolean) {
    return this.db
      .update(clientDeliveryMilestones)
      .set({ clientVisible, updatedAt: new Date() })
      .where(
        and(
          eq(clientDeliveryMilestones.tenantId, tenantId),
          eq(clientDeliveryMilestones.id, id),
        ),
      );
  }

  insertRequest(input: typeof portalRequests.$inferInsert) {
    return this.db
      .insert(portalRequests)
      .values(input)
      .returning()
      .then((rows) => rows[0]);
  }

  request(tenantId: string, id: string) {
    return this.db
      .select()
      .from(portalRequests)
      .where(
        and(eq(portalRequests.tenantId, tenantId), eq(portalRequests.id, id)),
      )
      .then((rows) => rows[0] ?? null);
  }

  requestsForClient(tenantId: string, clientId: string) {
    return this.db
      .select()
      .from(portalRequests)
      .where(
        and(
          eq(portalRequests.tenantId, tenantId),
          eq(portalRequests.clientId, clientId),
        ),
      )
      .orderBy(desc(portalRequests.createdAt));
  }

  requestsForTenant(tenantId: string) {
    return this.db
      .select()
      .from(portalRequests)
      .where(eq(portalRequests.tenantId, tenantId))
      .orderBy(desc(portalRequests.createdAt));
  }

  updateRequest(
    tenantId: string,
    id: string,
    patch: Partial<typeof portalRequests.$inferInsert>,
  ) {
    return this.db
      .update(portalRequests)
      .set({ ...patch, updatedAt: new Date() })
      .where(
        and(eq(portalRequests.tenantId, tenantId), eq(portalRequests.id, id)),
      )
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  insertFile(input: typeof portalFiles.$inferInsert) {
    return this.db
      .insert(portalFiles)
      .values(input)
      .returning()
      .then((rows) => rows[0]);
  }

  file(tenantId: string, id: string) {
    return this.db
      .select()
      .from(portalFiles)
      .where(and(eq(portalFiles.tenantId, tenantId), eq(portalFiles.id, id)))
      .then((rows) => rows[0] ?? null);
  }

  filesForClient(tenantId: string, clientId: string) {
    return this.db
      .select()
      .from(portalFiles)
      .where(
        and(
          eq(portalFiles.tenantId, tenantId),
          eq(portalFiles.clientId, clientId),
        ),
      )
      .orderBy(desc(portalFiles.createdAt));
  }

  filesForTenant(tenantId: string) {
    return this.db
      .select()
      .from(portalFiles)
      .where(eq(portalFiles.tenantId, tenantId))
      .orderBy(desc(portalFiles.createdAt));
  }

  updateFile(
    tenantId: string,
    id: string,
    patch: Partial<typeof portalFiles.$inferInsert>,
  ) {
    return this.db
      .update(portalFiles)
      .set(patch)
      .where(and(eq(portalFiles.tenantId, tenantId), eq(portalFiles.id, id)))
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  insertUpdate(input: typeof portalUpdates.$inferInsert) {
    return this.db
      .insert(portalUpdates)
      .values(input)
      .returning()
      .then((rows) => rows[0]);
  }

  updatesForClient(tenantId: string, clientId: string) {
    return this.db
      .select({
        id: portalUpdates.id,
        title: portalUpdates.title,
        body: portalUpdates.body,
        deliveryId: portalUpdates.deliveryId,
        createdAt: portalUpdates.createdAt,
      })
      .from(portalUpdates)
      .where(
        and(
          eq(portalUpdates.tenantId, tenantId),
          eq(portalUpdates.clientId, clientId),
        ),
      )
      .orderBy(desc(portalUpdates.createdAt));
  }

  insertReview(input: typeof portalReviews.$inferInsert) {
    return this.db
      .insert(portalReviews)
      .values(input)
      .returning()
      .then((rows) => rows[0]);
  }

  review(tenantId: string, id: string) {
    return this.db
      .select()
      .from(portalReviews)
      .where(
        and(eq(portalReviews.tenantId, tenantId), eq(portalReviews.id, id)),
      )
      .then((rows) => rows[0] ?? null);
  }

  reviewsForClient(tenantId: string, clientId: string) {
    return this.db
      .select()
      .from(portalReviews)
      .where(
        and(
          eq(portalReviews.tenantId, tenantId),
          eq(portalReviews.clientId, clientId),
        ),
      )
      .orderBy(desc(portalReviews.createdAt));
  }

  reviewsForTenant(tenantId: string) {
    return this.db
      .select()
      .from(portalReviews)
      .where(eq(portalReviews.tenantId, tenantId))
      .orderBy(desc(portalReviews.createdAt));
  }

  updateReview(
    tenantId: string,
    id: string,
    patch: Partial<typeof portalReviews.$inferInsert>,
  ) {
    return this.db
      .update(portalReviews)
      .set(patch)
      .where(
        and(eq(portalReviews.tenantId, tenantId), eq(portalReviews.id, id)),
      )
      .returning()
      .then((rows) => rows[0] ?? null);
  }

  async addEvent(input: typeof portalEvents.$inferInsert) {
    const existing = await this.db
      .select({ id: portalEvents.id })
      .from(portalEvents)
      .where(
        and(
          eq(portalEvents.tenantId, input.tenantId),
          eq(portalEvents.clientId, input.clientId),
          eq(portalEvents.eventType, input.eventType),
        ),
      )
      .then((rows) => rows[0]);
    if (existing) return false;
    await this.db.insert(portalEvents).values(input);
    return true;
  }

  events(tenantId: string) {
    return this.db
      .select({
        id: portalEvents.id,
        clientId: portalEvents.clientId,
        eventType: portalEvents.eventType,
        note: portalEvents.note,
        createdAt: portalEvents.createdAt,
      })
      .from(portalEvents)
      .where(eq(portalEvents.tenantId, tenantId))
      .orderBy(desc(portalEvents.createdAt));
  }

  overdueRequests(tenantId: string, now: Date) {
    return this.db
      .select()
      .from(portalRequests)
      .where(
        and(
          eq(portalRequests.tenantId, tenantId),
          eq(portalRequests.status, 'awaiting_client'),
          sql`${portalRequests.dueAt} is not null`,
          sql`${portalRequests.dueAt} < ${now}`,
        ),
      );
  }

  async analytics(tenantId: string, now: Date) {
    const clientRows = await this.db
      .select({ status: portalClients.status })
      .from(portalClients)
      .where(eq(portalClients.tenantId, tenantId));
    const invitations = await this.db
      .select({ usedAt: portalInvitations.usedAt })
      .from(portalInvitations)
      .where(eq(portalInvitations.tenantId, tenantId));
    const sessions = await this.db
      .select({ id: portalSessions.id })
      .from(portalSessions)
      .where(
        and(
          eq(portalSessions.tenantId, tenantId),
          isNull(portalSessions.revokedAt),
          gt(portalSessions.expiresAt, now),
        ),
      );
    const requests = await this.requestsForTenant(tenantId);
    const files = await this.filesForTenant(tenantId);
    const reviews = await this.reviewsForTenant(tenantId);
    return {
      invited: clientRows.filter((row) => row.status === 'invited').length,
      active: clientRows.filter((row) => row.status === 'active').length,
      revoked: clientRows.filter((row) => row.status === 'revoked').length,
      invitationsSent: invitations.length,
      invitationsAccepted: invitations.filter((row) => row.usedAt).length,
      activeSessions: sessions.length,
      pendingActions: requests.filter((row) =>
        ['open', 'awaiting_client'].includes(row.status),
      ).length,
      submissions: files.length,
      feedbackSubmitted: reviews.filter(
        (row) => row.status === 'feedback_submitted',
      ).length,
      clientRequests: requests.filter((row) => row.origin === 'client').length,
      reviews: reviews.length,
      outstandingInformation: requests.filter(
        (row) =>
          row.requestType === 'information' && row.status === 'awaiting_client',
      ).length,
      countedRequests: countValue(requests.length),
    };
  }

  audit(input: {
    tenantId: string;
    userId?: string | null;
    action: string;
    entityId?: string | null;
    description: string;
  }) {
    return this.db.insert(auditLogs).values({
      tenantId: input.tenantId,
      userId: input.userId ?? null,
      action: input.action,
      entityType: 'client_portal',
      entityId: input.entityId ?? null,
      description: input.description.slice(0, 500),
    });
  }
}
