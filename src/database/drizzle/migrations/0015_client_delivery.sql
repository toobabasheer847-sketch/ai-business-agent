CREATE TABLE IF NOT EXISTS "client_deliveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "company_id" uuid NOT NULL,
  "proposal_id" uuid NOT NULL,
  "prospect_id" uuid,
  "title" varchar(180) NOT NULL,
  "scope_excerpt" varchar(800) NOT NULL,
  "status" varchar(40) DEFAULT 'awaiting_kickoff' NOT NULL,
  "owner_id" uuid,
  "start_at" timestamp with time zone,
  "expected_completion_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "outcome" varchar(500),
  "plan_confirmed_at" timestamp with time zone,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "client_delivery_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "delivery_id" uuid NOT NULL,
  "event_type" varchar(80) NOT NULL,
  "note" varchar(400) NOT NULL,
  "actor_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "client_onboarding_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "delivery_id" uuid NOT NULL,
  "item_key" varchar(60) NOT NULL,
  "title" varchar(180) NOT NULL,
  "detail" varchar(500) NOT NULL,
  "evidence" varchar(500) NOT NULL,
  "status" varchar(30) DEFAULT 'pending' NOT NULL,
  "required" boolean DEFAULT true NOT NULL,
  "completed_at" timestamp with time zone,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "client_delivery_milestones" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "delivery_id" uuid NOT NULL,
  "phase" varchar(80) NOT NULL,
  "title" varchar(180) NOT NULL,
  "description" varchar(500) NOT NULL,
  "owner_id" uuid,
  "start_at" timestamp with time zone,
  "due_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "status" varchar(30) DEFAULT 'not_started' NOT NULL,
  "task_id" uuid,
  "client_visible" boolean DEFAULT false NOT NULL,
  "notes" varchar(500),
  "evidence" varchar(500),
  "source" varchar(20) DEFAULT 'manager' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "client_delivery_plan_drafts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "delivery_id" uuid NOT NULL,
  "body" text NOT NULL,
  "missing" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "client_delivery_risks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "delivery_id" uuid NOT NULL,
  "signal_key" varchar(180) NOT NULL,
  "category" varchar(40) NOT NULL,
  "severity" varchar(30) NOT NULL,
  "confidence" varchar(20) NOT NULL,
  "description" varchar(500) NOT NULL,
  "evidence" varchar(800) NOT NULL,
  "milestone_id" uuid,
  "task_id" uuid,
  "status" varchar(20) DEFAULT 'open' NOT NULL,
  "suggested_action" varchar(400) NOT NULL,
  "detected_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "client_scope_changes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "delivery_id" uuid NOT NULL,
  "company_id" uuid NOT NULL,
  "proposal_id" uuid,
  "signal_key" varchar(180),
  "description" varchar(800) NOT NULL,
  "origin" varchar(20) NOT NULL,
  "evidence" varchar(800) NOT NULL,
  "impact_note" varchar(500) NOT NULL,
  "status" varchar(30) DEFAULT 'draft' NOT NULL,
  "owner_id" uuid,
  "approval_id" uuid,
  "decision_note" varchar(500),
  "decided_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "resolved_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "client_delivery_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "delivery_id" uuid NOT NULL,
  "kind" varchar(40) NOT NULL,
  "body" varchar(800) NOT NULL,
  "resolution_status" varchar(30),
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

DO $$
BEGIN
  ALTER TABLE "client_deliveries" ADD CONSTRAINT "client_deliveries_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_deliveries" ADD CONSTRAINT "client_deliveries_company_fk" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_deliveries" ADD CONSTRAINT "client_deliveries_proposal_fk" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_delivery_events" ADD CONSTRAINT "client_delivery_events_delivery_fk" FOREIGN KEY ("delivery_id") REFERENCES "client_deliveries"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_onboarding_items" ADD CONSTRAINT "client_onboarding_items_delivery_fk" FOREIGN KEY ("delivery_id") REFERENCES "client_deliveries"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_delivery_milestones" ADD CONSTRAINT "client_delivery_milestones_delivery_fk" FOREIGN KEY ("delivery_id") REFERENCES "client_deliveries"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_delivery_milestones" ADD CONSTRAINT "client_delivery_milestones_task_fk" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE set null ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_delivery_plan_drafts" ADD CONSTRAINT "client_delivery_plan_drafts_delivery_fk" FOREIGN KEY ("delivery_id") REFERENCES "client_deliveries"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_delivery_risks" ADD CONSTRAINT "client_delivery_risks_delivery_fk" FOREIGN KEY ("delivery_id") REFERENCES "client_deliveries"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_scope_changes" ADD CONSTRAINT "client_scope_changes_delivery_fk" FOREIGN KEY ("delivery_id") REFERENCES "client_deliveries"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "client_delivery_reviews" ADD CONSTRAINT "client_delivery_reviews_delivery_fk" FOREIGN KEY ("delivery_id") REFERENCES "client_deliveries"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "client_deliveries_proposal_unique" ON "client_deliveries" ("tenant_id", "proposal_id");
CREATE INDEX IF NOT EXISTS "client_deliveries_status_idx" ON "client_deliveries" ("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "client_delivery_events_idx" ON "client_delivery_events" ("tenant_id", "delivery_id", "created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "client_onboarding_items_key_unique" ON "client_onboarding_items" ("tenant_id", "delivery_id", "item_key");
CREATE UNIQUE INDEX IF NOT EXISTS "client_delivery_milestones_title_unique" ON "client_delivery_milestones" ("tenant_id", "delivery_id", "title");
CREATE UNIQUE INDEX IF NOT EXISTS "client_delivery_plan_drafts_unique" ON "client_delivery_plan_drafts" ("tenant_id", "delivery_id");
CREATE UNIQUE INDEX IF NOT EXISTS "client_delivery_risks_key_unique" ON "client_delivery_risks" ("tenant_id", "signal_key");
CREATE UNIQUE INDEX IF NOT EXISTS "client_scope_changes_signal_unique" ON "client_scope_changes" ("tenant_id", "signal_key");
CREATE INDEX IF NOT EXISTS "client_scope_changes_idx" ON "client_scope_changes" ("tenant_id", "delivery_id");

ALTER TABLE "workflows" DROP CONSTRAINT IF EXISTS "workflows_trigger_check";
DO $$
BEGIN
  ALTER TABLE "workflows" ADD CONSTRAINT "workflows_trigger_check"
    CHECK ("trigger_type" IN (
      'manual', 'scheduled', 'new_lead', 'task_overdue', 'proposal_expiring', 'approval_completed', 'exception_detected',
      'customer_conversation_started', 'customer_lead_created', 'customer_handoff', 'customer_complaint', 'customer_unresolved', 'customer_resolved',
      'customer_reply', 'proposal_sent', 'proposal_viewed', 'proposal_accepted', 'proposal_rejected', 'task_completed', 'human_handoff_requested', 'follow_up_due',
      'customer_at_risk', 'relationship_health_changed', 'customer_inactivity_detected', 'unanswered_message_detected',
      'customer_feedback_received', 'retention_plan_created', 'retention_action_completed',
      'growth_opportunity_identified', 'growth_priority_changed', 'growth_opportunity_assigned', 'growth_opportunity_qualified',
      'growth_opportunity_stalled', 'proposal_follow_up_required', 'customer_expansion_detected', 'lead_conversion_recommended',
      'growth_plan_created', 'growth_action_completed', 'growth_status_changed',
      'delivery_created', 'delivery_onboarding_started', 'delivery_kickoff_completed', 'delivery_milestone_created',
      'delivery_milestone_completed', 'delivery_milestone_overdue', 'delivery_blocked', 'delivery_client_input_required',
      'delivery_scope_submitted', 'delivery_scope_approved', 'delivery_scope_rejected', 'delivery_completed'
    ));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
