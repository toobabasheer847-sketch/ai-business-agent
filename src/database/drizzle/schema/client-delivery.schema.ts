import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { companies } from './company.schema';
import { proposals } from './proposal.schema';
import { prospects } from './prospect.schema';
import { tasks } from './task.schema';
import { tenants } from './tenant.schema';
import { users } from './user.schema';

export const clientDeliveries = pgTable(
  'client_deliveries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    proposalId: uuid('proposal_id')
      .notNull()
      .references(() => proposals.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    prospectId: uuid('prospect_id').references(() => prospects.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    title: varchar('title', { length: 180 }).notNull(),
    scopeExcerpt: varchar('scope_excerpt', { length: 800 }).notNull(),
    status: varchar('status', { length: 40 }).notNull().default('awaiting_kickoff'),
    ownerId: uuid('owner_id').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    startAt: timestamp('start_at', { withTimezone: true }),
    expectedCompletionAt: timestamp('expected_completion_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    outcome: varchar('outcome', { length: 500 }),
    planConfirmedAt: timestamp('plan_confirmed_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    proposalUnique: uniqueIndex('client_deliveries_proposal_unique').on(
      table.tenantId,
      table.proposalId,
    ),
    statusIdx: index('client_deliveries_status_idx').on(table.tenantId, table.status),
  }),
);

export const clientDeliveryEvents = pgTable(
  'client_delivery_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => clientDeliveries.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    note: varchar('note', { length: 400 }).notNull(),
    actorId: uuid('actor_id').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    deliveryIdx: index('client_delivery_events_idx').on(
      table.tenantId,
      table.deliveryId,
      table.createdAt,
    ),
    typeIdx: index('client_delivery_events_type_idx').on(
      table.tenantId,
      table.deliveryId,
      table.eventType,
    ),
  }),
);

export const clientOnboardingItems = pgTable(
  'client_onboarding_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => clientDeliveries.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    itemKey: varchar('item_key', { length: 60 }).notNull(),
    title: varchar('title', { length: 180 }).notNull(),
    detail: varchar('detail', { length: 500 }).notNull(),
    evidence: varchar('evidence', { length: 500 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    required: boolean('required').notNull().default(true),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedBy: uuid('updated_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    keyUnique: uniqueIndex('client_onboarding_items_key_unique').on(
      table.tenantId,
      table.deliveryId,
      table.itemKey,
    ),
  }),
);

export const clientDeliveryMilestones = pgTable(
  'client_delivery_milestones',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => clientDeliveries.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    phase: varchar('phase', { length: 80 }).notNull(),
    title: varchar('title', { length: 180 }).notNull(),
    description: varchar('description', { length: 500 }).notNull(),
    ownerId: uuid('owner_id').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    startAt: timestamp('start_at', { withTimezone: true }),
    dueAt: timestamp('due_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    status: varchar('status', { length: 30 }).notNull().default('not_started'),
    taskId: uuid('task_id').references(() => tasks.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    clientVisible: boolean('client_visible').notNull().default(false),
    notes: varchar('notes', { length: 500 }),
    evidence: varchar('evidence', { length: 500 }),
    source: varchar('source', { length: 20 }).notNull().default('manager'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    titleUnique: uniqueIndex('client_delivery_milestones_title_unique').on(
      table.tenantId,
      table.deliveryId,
      table.title,
    ),
    deliveryIdx: index('client_delivery_milestones_idx').on(table.tenantId, table.deliveryId),
  }),
);

export const clientDeliveryPlanDrafts = pgTable(
  'client_delivery_plan_drafts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => clientDeliveries.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    body: text('body').notNull(),
    missing: text('missing').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    deliveryUnique: uniqueIndex('client_delivery_plan_drafts_unique').on(
      table.tenantId,
      table.deliveryId,
    ),
  }),
);

export const clientDeliveryRisks = pgTable(
  'client_delivery_risks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => clientDeliveries.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    signalKey: varchar('signal_key', { length: 180 }).notNull(),
    category: varchar('category', { length: 40 }).notNull(),
    severity: varchar('severity', { length: 30 }).notNull(),
    confidence: varchar('confidence', { length: 20 }).notNull(),
    description: varchar('description', { length: 500 }).notNull(),
    evidence: varchar('evidence', { length: 800 }).notNull(),
    milestoneId: uuid('milestone_id'),
    taskId: uuid('task_id'),
    status: varchar('status', { length: 20 }).notNull().default('open'),
    suggestedAction: varchar('suggested_action', { length: 400 }).notNull(),
    detectedAt: timestamp('detected_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    keyUnique: uniqueIndex('client_delivery_risks_key_unique').on(table.tenantId, table.signalKey),
  }),
);

export const clientScopeChanges = pgTable(
  'client_scope_changes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => clientDeliveries.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    proposalId: uuid('proposal_id').references(() => proposals.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    signalKey: varchar('signal_key', { length: 180 }),
    description: varchar('description', { length: 800 }).notNull(),
    origin: varchar('origin', { length: 20 }).notNull(),
    evidence: varchar('evidence', { length: 800 }).notNull(),
    impactNote: varchar('impact_note', { length: 500 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('draft'),
    ownerId: uuid('owner_id').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    approvalId: uuid('approval_id'),
    decisionNote: varchar('decision_note', { length: 500 }),
    decidedBy: uuid('decided_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    signalUnique: uniqueIndex('client_scope_changes_signal_unique').on(
      table.tenantId,
      table.signalKey,
    ),
    deliveryIdx: index('client_scope_changes_idx').on(table.tenantId, table.deliveryId),
  }),
);

export const clientDeliveryReviews = pgTable(
  'client_delivery_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    deliveryId: uuid('delivery_id')
      .notNull()
      .references(() => clientDeliveries.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    kind: varchar('kind', { length: 40 }).notNull(),
    body: varchar('body', { length: 800 }).notNull(),
    resolutionStatus: varchar('resolution_status', { length: 30 }),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    deliveryIdx: index('client_delivery_reviews_idx').on(table.tenantId, table.deliveryId),
  }),
);
