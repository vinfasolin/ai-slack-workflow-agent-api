CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint

CREATE TABLE "ai_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"type" varchar(128) NOT NULL,
	"status" varchar(32) DEFAULT 'queued' NOT NULL,
	"input_json" jsonb NOT NULL,
	"output_json" jsonb,
	"error_message" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"actor_type" varchar(64) NOT NULL,
	"actor_id" varchar(128),
	"action" varchar(128) NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slack_channels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"slack_channel_id" varchar(64) NOT NULL,
	"name" varchar(255),
	"is_private" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slack_commands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"team_id" varchar(64) NOT NULL,
	"channel_id" varchar(64) NOT NULL,
	"user_id" varchar(64) NOT NULL,
	"command" varchar(128) NOT NULL,
	"text" text,
	"payload_json" jsonb NOT NULL,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slack_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"slack_event_id" varchar(128),
	"team_id" varchar(64),
	"event_type" varchar(128) NOT NULL,
	"payload_json" jsonb NOT NULL,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slack_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"slack_user_id" varchar(64) NOT NULL,
	"name" varchar(255),
	"email" varchar(255),
	"is_bot" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slack_workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slack_team_id" varchar(64) NOT NULL,
	"team_name" varchar(255),
	"bot_user_id" varchar(64),
	"access_token_encrypted" text,
	"installed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"slack_user_id" varchar(64) NOT NULL,
	"preferred_language" varchar(32),
	"timezone" varchar(64),
	"response_style" varchar(64),
	"allow_direct_messages" boolean DEFAULT true NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_outputs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"job_id" uuid,
	"type" varchar(128) NOT NULL,
	"title" varchar(255),
	"content" text NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_prompt_embeddings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"prompt_id" uuid NOT NULL,
	"vector_index_id" uuid,
	"prompt_key" varchar(128) NOT NULL,
	"chunk_index" integer DEFAULT 0 NOT NULL,
	"chunk_content" text NOT NULL,
	"embedding_model" varchar(128) DEFAULT 'text-embedding-3-small' NOT NULL,
	"dimensions" integer DEFAULT 1536 NOT NULL,
	"embedding" vector(1536) NOT NULL,
	"source_hash" varchar(128),
	"content_hash" varchar(128),
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_prompts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"key" varchar(128) NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"content" text NOT NULL,
	"prompt_type" varchar(64) DEFAULT 'custom' NOT NULL,
	"scope" varchar(64) DEFAULT 'slack' NOT NULL,
	"language" varchar(32) DEFAULT 'en-US' NOT NULL,
	"trigger_terms_json" jsonb,
	"metadata_json" jsonb,
	"priority" integer DEFAULT 100 NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_indexed_at" timestamp with time zone,
	"content_hash" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"default_language" varchar(32) DEFAULT 'en-US' NOT NULL,
	"timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
	"response_style" varchar(64) DEFAULT 'professional' NOT NULL,
	"default_text_model" varchar(128),
	"default_vision_model" varchar(128),
	"default_image_model" varchar(128),
	"default_transcription_model" varchar(128),
	"default_tts_model" varchar(128),
	"default_tts_voice" varchar(64),
	"default_embedding_model" varchar(128) DEFAULT 'text-embedding-3-small' NOT NULL,
	"default_embedding_dimensions" integer DEFAULT 1536 NOT NULL,
	"allow_image_generation" boolean DEFAULT true NOT NULL,
	"allow_image_analysis" boolean DEFAULT true NOT NULL,
	"allow_audio_transcription" boolean DEFAULT true NOT NULL,
	"allow_audio_generation" boolean DEFAULT true NOT NULL,
	"allow_semantic_prompt_search" boolean DEFAULT true NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_vector_indexes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"source_type" varchar(64) DEFAULT 'prompts' NOT NULL,
	"scope" varchar(64) DEFAULT 'slack' NOT NULL,
	"storage_mode" varchar(64) DEFAULT 'pgvector' NOT NULL,
	"embedding_model" varchar(128) DEFAULT 'text-embedding-3-small' NOT NULL,
	"dimensions" integer DEFAULT 1536 NOT NULL,
	"index_version" varchar(128) DEFAULT 'v1-pgvector-prompts' NOT NULL,
	"index_file_path" text,
	"metadata_file_path" text,
	"total_documents" integer DEFAULT 0 NOT NULL,
	"total_chunks" integer DEFAULT 0 NOT NULL,
	"checksum" varchar(128),
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"last_built_at" timestamp with time zone,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_jobs" ADD CONSTRAINT "ai_jobs_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slack_channels" ADD CONSTRAINT "slack_channels_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slack_commands" ADD CONSTRAINT "slack_commands_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slack_events" ADD CONSTRAINT "slack_events_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slack_users" ADD CONSTRAINT "slack_users_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_outputs" ADD CONSTRAINT "workflow_outputs_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_outputs" ADD CONSTRAINT "workflow_outputs_job_id_ai_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."ai_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_prompt_embeddings" ADD CONSTRAINT "workspace_prompt_embeddings_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_prompt_embeddings" ADD CONSTRAINT "workspace_prompt_embeddings_prompt_id_workspace_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."workspace_prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_prompt_embeddings" ADD CONSTRAINT "workspace_prompt_embeddings_vector_index_id_workspace_vector_indexes_id_fk" FOREIGN KEY ("vector_index_id") REFERENCES "public"."workspace_vector_indexes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_prompts" ADD CONSTRAINT "workspace_prompts_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_settings" ADD CONSTRAINT "workspace_settings_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_vector_indexes" ADD CONSTRAINT "workspace_vector_indexes_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_jobs_status_idx" ON "ai_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "ai_jobs_type_idx" ON "ai_jobs" USING btree ("type");--> statement-breakpoint
CREATE INDEX "ai_jobs_workspace_status_idx" ON "ai_jobs" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "audit_logs_action_idx" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "audit_logs_workspace_idx" ON "audit_logs" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" USING btree ("actor_type","actor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "slack_channels_workspace_channel_unique" ON "slack_channels" USING btree ("workspace_id","slack_channel_id");--> statement-breakpoint
CREATE INDEX "slack_channels_slack_channel_idx" ON "slack_channels" USING btree ("slack_channel_id");--> statement-breakpoint
CREATE INDEX "slack_commands_team_command_idx" ON "slack_commands" USING btree ("team_id","command");--> statement-breakpoint
CREATE INDEX "slack_commands_workspace_idx" ON "slack_commands" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "slack_commands_created_at_idx" ON "slack_commands" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "slack_events_slack_event_id_unique" ON "slack_events" USING btree ("slack_event_id");--> statement-breakpoint
CREATE INDEX "slack_events_team_idx" ON "slack_events" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "slack_events_event_type_idx" ON "slack_events" USING btree ("event_type");--> statement-breakpoint
CREATE UNIQUE INDEX "slack_users_workspace_user_unique" ON "slack_users" USING btree ("workspace_id","slack_user_id");--> statement-breakpoint
CREATE INDEX "slack_users_slack_user_idx" ON "slack_users" USING btree ("slack_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "slack_workspaces_slack_team_id_unique" ON "slack_workspaces" USING btree ("slack_team_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_preferences_workspace_user_unique" ON "user_preferences" USING btree ("workspace_id","slack_user_id");--> statement-breakpoint
CREATE INDEX "user_preferences_workspace_idx" ON "user_preferences" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "user_preferences_slack_user_idx" ON "user_preferences" USING btree ("slack_user_id");--> statement-breakpoint
CREATE INDEX "workflow_outputs_type_idx" ON "workflow_outputs" USING btree ("type");--> statement-breakpoint
CREATE INDEX "workflow_outputs_workspace_idx" ON "workflow_outputs" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "workflow_outputs_job_idx" ON "workflow_outputs" USING btree ("job_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_prompt_embeddings_prompt_chunk_model_unique" ON "workspace_prompt_embeddings" USING btree ("prompt_id","chunk_index","embedding_model");--> statement-breakpoint
CREATE INDEX "workspace_prompt_embeddings_workspace_idx" ON "workspace_prompt_embeddings" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "workspace_prompt_embeddings_prompt_idx" ON "workspace_prompt_embeddings" USING btree ("prompt_id");--> statement-breakpoint
CREATE INDEX "workspace_prompt_embeddings_vector_index_idx" ON "workspace_prompt_embeddings" USING btree ("vector_index_id");--> statement-breakpoint
CREATE INDEX "workspace_prompt_embeddings_content_hash_idx" ON "workspace_prompt_embeddings" USING btree ("content_hash");--> statement-breakpoint
CREATE INDEX "workspace_prompt_embeddings_embedding_hnsw_idx" ON "workspace_prompt_embeddings" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_prompts_workspace_key_unique" ON "workspace_prompts" USING btree ("workspace_id","key");--> statement-breakpoint
CREATE INDEX "workspace_prompts_workspace_active_idx" ON "workspace_prompts" USING btree ("workspace_id","is_active");--> statement-breakpoint
CREATE INDEX "workspace_prompts_workspace_type_idx" ON "workspace_prompts" USING btree ("workspace_id","prompt_type");--> statement-breakpoint
CREATE INDEX "workspace_prompts_workspace_scope_idx" ON "workspace_prompts" USING btree ("workspace_id","scope");--> statement-breakpoint
CREATE INDEX "workspace_prompts_content_hash_idx" ON "workspace_prompts" USING btree ("content_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_settings_workspace_unique" ON "workspace_settings" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_vector_indexes_workspace_source_scope_unique" ON "workspace_vector_indexes" USING btree ("workspace_id","source_type","scope");--> statement-breakpoint
CREATE INDEX "workspace_vector_indexes_workspace_status_idx" ON "workspace_vector_indexes" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "workspace_vector_indexes_workspace_version_idx" ON "workspace_vector_indexes" USING btree ("workspace_id","index_version");