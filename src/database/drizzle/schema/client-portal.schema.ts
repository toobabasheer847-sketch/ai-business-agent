import {
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { clientDeliveries } from './client-delivery.schema';
import { companies } from './company.schema';
import { leads } from './lead.schema';
import { tenants } from './tenant.schema';
import { users } from './user.schema';

export const portalClients = pgTable(
  'portal_clients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    leadId: uuid('lead_id').references(() => leads.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    email: varchar('email', { length: 180 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('invited'),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    emailUnique: uniqueIndex('portal_clients_email_unique').on(table.tenantId, table.email),
    companyIdx: index('portal_clients_company_idx').on(table.tenantId, table.companyId),
  }),
);

export const portalInvitations = pgTable(
  'portal_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => portalClients.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    hashUnique: uniqueIndex('portal_invitations_hash_unique').on(table.tokenHash),
  }),
);

export const portalSessions = pgTable(
  'portal_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => portalClients.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    hashUnique: uniqueIndex('portal_sessions_hash_unique').on(table.tokenHash),
  }),
);

export const portalDeliveryShares = pgTable(
  'portal_delivery_shares',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => clientDeliveries.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    publishedBy: uuid('published_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    deliveryUnique: uniqueIndex('portal_delivery_shares_unique').on(
      table.tenantId,
      table.deliveryId,
    ),
  }),
);

export const portalRequests = pgTable(
  'portal_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => portalClients.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id').references(() => clientDeliveries.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    requestType: varchar('request_type', { length: 40 }).notNull(),
    title: varchar('title', { length: 180 }).notNull(),
    description: varchar('description', { length: 800 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('open'),
    origin: varchar('origin', { length: 20 }).notNull(),
    requestedBy: uuid('requested_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    response: varchar('response', { length: 800 }),
    dueAt: timestamp('due_at', { withTimezone: true }),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    clientIdx: index('portal_requests_client_idx').on(table.tenantId, table.clientId),
  }),
);

export const portalFiles = pgTable(
  'portal_files',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => portalClients.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id').references(() => clientDeliveries.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    requestId: uuid('request_id').references(() => portalRequests.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    originalName: varchar('original_name', { length: 200 }).notNull(),
    storageKey: varchar('storage_key', { length: 300 }).notNull(),
    byteSize: integer('byte_size').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('submitted'),
    reviewNote: varchar('review_note', { length: 500 }),
    reviewedBy: uuid('reviewed_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    clientIdx: index('portal_files_client_idx').on(table.tenantId, table.clientId),
  }),
);

export const portalUpdates = pgTable(
  'portal_updates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => portalClients.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id').references(() => clientDeliveries.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    title: varchar('title', { length: 180 }).notNull(),
    body: varchar('body', { length: 800 }).notNull(),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    clientIdx: index('portal_updates_client_idx').on(table.tenantId, table.clientId),
  }),
);

export const portalReviews = pgTable(
  'portal_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => portalClients.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => clientDeliveries.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    milestoneId: uuid('milestone_id'),
    title: varchar('title', { length: 180 }).notNull(),
    description: varchar('description', { length: 800 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('awaiting_review'),
    feedback: varchar('feedback', { length: 800 }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    decidedBy: uuid('decided_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    clientIdx: index('portal_reviews_client_idx').on(table.tenantId, table.clientId),
  }),
);

export const portalEvents = pgTable(
  'portal_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    clientId: uuid('client_id')
      .notNull()
      .references(() => portalClients.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    note: varchar('note', { length: 400 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    eventUnique: uniqueIndex('portal_events_unique').on(
      table.tenantId,
      table.clientId,
      table.eventType,
    ),
  }),
);
