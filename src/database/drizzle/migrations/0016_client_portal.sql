CREATE TABLE IF NOT EXISTS "portal_clients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "company_id" uuid NOT NULL,
  "lead_id" uuid,
  "email" varchar(180) NOT NULL,
  "status" varchar(20) DEFAULT 'invited' NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "portal_invitations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "client_id" uuid NOT NULL,
  "token_hash" varchar(64) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "used_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "portal_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "client_id" uuid NOT NULL,
  "token_hash" varchar(64) NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "portal_delivery_shares" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "company_id" uuid NOT NULL,
  "delivery_id" uuid NOT NULL,
  "published_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "portal_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "client_id" uuid NOT NULL,
  "company_id" uuid NOT NULL,
  "delivery_id" uuid,
  "request_type" varchar(40) NOT NULL,
  "title" varchar(180) NOT NULL,
  "description" varchar(800) NOT NULL,
  "status" varchar(30) DEFAULT 'open' NOT NULL,
  "origin" varchar(20) NOT NULL,
  "requested_by" uuid,
  "response" varchar(800),
  "due_at" timestamp with time zone,
  "responded_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "portal_files" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "client_id" uuid NOT NULL,
  "delivery_id" uuid,
  "request_id" uuid,
  "original_name" varchar(200) NOT NULL,
  "storage_key" varchar(300) NOT NULL,
  "byte_size" integer NOT NULL,
  "status" varchar(20) DEFAULT 'submitted' NOT NULL,
  "review_note" varchar(500),
  "reviewed_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "portal_updates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "client_id" uuid NOT NULL,
  "company_id" uuid NOT NULL,
  "delivery_id" uuid,
  "title" varchar(180) NOT NULL,
  "body" varchar(800) NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "portal_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "client_id" uuid NOT NULL,
  "delivery_id" uuid NOT NULL,
  "milestone_id" uuid,
  "title" varchar(180) NOT NULL,
  "description" varchar(800) NOT NULL,
  "status" varchar(30) DEFAULT 'awaiting_review' NOT NULL,
  "feedback" varchar(800),
  "submitted_at" timestamp with time zone,
  "decided_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "portal_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "client_id" uuid NOT NULL,
  "event_type" varchar(80) NOT NULL,
  "note" varchar(400) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "portal_clients_email_unique" ON "portal_clients" ("tenant_id", "email");
CREATE INDEX IF NOT EXISTS "portal_clients_company_idx" ON "portal_clients" ("tenant_id", "company_id");
CREATE UNIQUE INDEX IF NOT EXISTS "portal_invitations_hash_unique" ON "portal_invitations" ("token_hash");
CREATE UNIQUE INDEX IF NOT EXISTS "portal_sessions_hash_unique" ON "portal_sessions" ("token_hash");
CREATE UNIQUE INDEX IF NOT EXISTS "portal_delivery_shares_unique" ON "portal_delivery_shares" ("tenant_id", "delivery_id");
CREATE INDEX IF NOT EXISTS "portal_requests_client_idx" ON "portal_requests" ("tenant_id", "client_id");
CREATE INDEX IF NOT EXISTS "portal_files_client_idx" ON "portal_files" ("tenant_id", "client_id");
CREATE INDEX IF NOT EXISTS "portal_updates_client_idx" ON "portal_updates" ("tenant_id", "client_id");
CREATE INDEX IF NOT EXISTS "portal_reviews_client_idx" ON "portal_reviews" ("tenant_id", "client_id");
CREATE UNIQUE INDEX IF NOT EXISTS "portal_events_unique" ON "portal_events" ("tenant_id", "client_id", "event_type");

DO $$
BEGIN
  ALTER TABLE "portal_clients" ADD CONSTRAINT "portal_clients_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "portal_clients" ADD CONSTRAINT "portal_clients_company_fk" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "portal_invitations" ADD CONSTRAINT "portal_invitations_client_fk" FOREIGN KEY ("client_id") REFERENCES "portal_clients"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "portal_sessions" ADD CONSTRAINT "portal_sessions_client_fk" FOREIGN KEY ("client_id") REFERENCES "portal_clients"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "portal_delivery_shares" ADD CONSTRAINT "portal_delivery_shares_delivery_fk" FOREIGN KEY ("delivery_id") REFERENCES "client_deliveries"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "portal_requests" ADD CONSTRAINT "portal_requests_client_fk" FOREIGN KEY ("client_id") REFERENCES "portal_clients"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "portal_files" ADD CONSTRAINT "portal_files_client_fk" FOREIGN KEY ("client_id") REFERENCES "portal_clients"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "portal_updates" ADD CONSTRAINT "portal_updates_client_fk" FOREIGN KEY ("client_id") REFERENCES "portal_clients"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "portal_reviews" ADD CONSTRAINT "portal_reviews_client_fk" FOREIGN KEY ("client_id") REFERENCES "portal_clients"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE "portal_events" ADD CONSTRAINT "portal_events_client_fk" FOREIGN KEY ("client_id") REFERENCES "portal_clients"("id") ON DELETE cascade ON UPDATE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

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
      'delivery_scope_submitted', 'delivery_scope_approved', 'delivery_scope_rejected', 'delivery_completed',
      'portal_client_invited', 'portal_client_activated', 'portal_request_created', 'portal_file_submitted',
      'portal_feedback_submitted', 'portal_review_completed', 'portal_input_overdue', 'portal_scope_submitted',
      'portal_update_published'
    ));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
