CREATE TABLE "agent_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"key" varchar(128) NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"default_language" varchar(32) DEFAULT 'en-US' NOT NULL,
	"timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
	"response_style" varchar(64) DEFAULT 'professional' NOT NULL,
	"system_instructions" text,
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
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_user_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"refresh_token_hash" text NOT NULL,
	"user_agent" text,
	"ip_address" varchar(64),
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"email_normalized" varchar(255) NOT NULL,
	"password_hash" text,
	"google_sub" varchar(255),
	"avatar_url" text,
	"role" varchar(32) DEFAULT 'user' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"last_login_at" timestamp with time zone,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" varchar(32) DEFAULT 'owner' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"metadata_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspace_prompts" ADD COLUMN "agent_config_id" uuid;--> statement-breakpoint
ALTER TABLE "agent_configs" ADD CONSTRAINT "agent_configs_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_user_sessions" ADD CONSTRAINT "app_user_sessions_user_id_app_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_slack_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."slack_workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_user_id_app_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_configs_workspace_key_unique" ON "agent_configs" USING btree ("workspace_id","key");--> statement-breakpoint
CREATE INDEX "agent_configs_workspace_idx" ON "agent_configs" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "agent_configs_workspace_active_idx" ON "agent_configs" USING btree ("workspace_id","is_active");--> statement-breakpoint
CREATE INDEX "agent_configs_workspace_default_idx" ON "agent_configs" USING btree ("workspace_id","is_default");--> statement-breakpoint
CREATE UNIQUE INDEX "app_user_sessions_refresh_token_hash_unique" ON "app_user_sessions" USING btree ("refresh_token_hash");--> statement-breakpoint
CREATE INDEX "app_user_sessions_user_idx" ON "app_user_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "app_user_sessions_expires_at_idx" ON "app_user_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "app_user_sessions_revoked_at_idx" ON "app_user_sessions" USING btree ("revoked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "app_users_email_normalized_unique" ON "app_users" USING btree ("email_normalized");--> statement-breakpoint
CREATE UNIQUE INDEX "app_users_google_sub_unique" ON "app_users" USING btree ("google_sub");--> statement-breakpoint
CREATE INDEX "app_users_role_idx" ON "app_users" USING btree ("role");--> statement-breakpoint
CREATE INDEX "app_users_active_idx" ON "app_users" USING btree ("is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_members_workspace_user_unique" ON "workspace_members" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "workspace_members_workspace_idx" ON "workspace_members" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "workspace_members_user_idx" ON "workspace_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "workspace_members_role_idx" ON "workspace_members" USING btree ("role");--> statement-breakpoint
ALTER TABLE "workspace_prompts" ADD CONSTRAINT "workspace_prompts_agent_config_id_agent_configs_id_fk" FOREIGN KEY ("agent_config_id") REFERENCES "public"."agent_configs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workspace_prompts_workspace_agent_idx" ON "workspace_prompts" USING btree ("workspace_id","agent_config_id");