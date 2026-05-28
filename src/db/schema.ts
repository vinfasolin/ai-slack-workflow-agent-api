import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  vector
} from "drizzle-orm/pg-core";

const EMBEDDING_DIMENSIONS = 1536;

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
};

export const appUsers = pgTable(
  "app_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    emailNormalized: varchar("email_normalized", { length: 255 }).notNull(),

    passwordHash: text("password_hash"),
    googleSub: varchar("google_sub", { length: 255 }),
    avatarUrl: text("avatar_url"),

    role: varchar("role", { length: 32 }).notNull().default("user"),
    isActive: boolean("is_active").notNull().default(true),
    emailVerified: boolean("email_verified").notNull().default(false),

    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    metadataJson: jsonb("metadata_json"),

    ...timestamps
  },
  (table) => ({
    emailNormalizedUnique: uniqueIndex("app_users_email_normalized_unique").on(
      table.emailNormalized
    ),
    googleSubUnique: uniqueIndex("app_users_google_sub_unique").on(table.googleSub),
    roleIndex: index("app_users_role_idx").on(table.role),
    activeIndex: index("app_users_active_idx").on(table.isActive)
  })
);

export const appUserSessions = pgTable(
  "app_user_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "cascade" }),

    refreshTokenHash: text("refresh_token_hash").notNull(),
    userAgent: text("user_agent"),
    ipAddress: varchar("ip_address", { length: 64 }),

    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),

    metadataJson: jsonb("metadata_json"),

    ...timestamps
  },
  (table) => ({
    refreshTokenHashUnique: uniqueIndex("app_user_sessions_refresh_token_hash_unique").on(
      table.refreshTokenHash
    ),
    userIndex: index("app_user_sessions_user_idx").on(table.userId),
    expiresAtIndex: index("app_user_sessions_expires_at_idx").on(table.expiresAt),
    revokedAtIndex: index("app_user_sessions_revoked_at_idx").on(table.revokedAt)
  })
);

export const slackWorkspaces = pgTable(
  "slack_workspaces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slackTeamId: varchar("slack_team_id", { length: 64 }).notNull(),
    teamName: varchar("team_name", { length: 255 }),
    botUserId: varchar("bot_user_id", { length: 64 }),
    accessTokenEncrypted: text("access_token_encrypted"),
    installedAt: timestamp("installed_at", { withTimezone: true }),
    ...timestamps
  },
  (table) => ({
    slackTeamIdUnique: uniqueIndex("slack_workspaces_slack_team_id_unique").on(table.slackTeamId)
  })
);

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => slackWorkspaces.id, { onDelete: "cascade" }),

    userId: uuid("user_id")
      .notNull()
      .references(() => appUsers.id, { onDelete: "cascade" }),

    role: varchar("role", { length: 32 }).notNull().default("owner"),
    isActive: boolean("is_active").notNull().default(true),
    metadataJson: jsonb("metadata_json"),

    ...timestamps
  },
  (table) => ({
    workspaceUserUnique: uniqueIndex("workspace_members_workspace_user_unique").on(
      table.workspaceId,
      table.userId
    ),
    workspaceIndex: index("workspace_members_workspace_idx").on(table.workspaceId),
    userIndex: index("workspace_members_user_idx").on(table.userId),
    roleIndex: index("workspace_members_role_idx").on(table.role)
  })
);

export const slackUsers = pgTable(
  "slack_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => slackWorkspaces.id, { onDelete: "cascade" }),
    slackUserId: varchar("slack_user_id", { length: 64 }).notNull(),
    name: varchar("name", { length: 255 }),
    email: varchar("email", { length: 255 }),
    isBot: boolean("is_bot").notNull().default(false),
    ...timestamps
  },
  (table) => ({
    workspaceUserUnique: uniqueIndex("slack_users_workspace_user_unique").on(
      table.workspaceId,
      table.slackUserId
    ),
    slackUserIndex: index("slack_users_slack_user_idx").on(table.slackUserId)
  })
);

export const slackChannels = pgTable(
  "slack_channels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => slackWorkspaces.id, { onDelete: "cascade" }),
    slackChannelId: varchar("slack_channel_id", { length: 64 }).notNull(),
    name: varchar("name", { length: 255 }),
    isPrivate: boolean("is_private").notNull().default(false),
    ...timestamps
  },
  (table) => ({
    workspaceChannelUnique: uniqueIndex("slack_channels_workspace_channel_unique").on(
      table.workspaceId,
      table.slackChannelId
    ),
    slackChannelIndex: index("slack_channels_slack_channel_idx").on(table.slackChannelId)
  })
);

export const agentConfigs = pgTable(
  "agent_configs",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => slackWorkspaces.id, { onDelete: "cascade" }),

    key: varchar("key", { length: 128 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),

    defaultLanguage: varchar("default_language", { length: 32 }).notNull().default("en-US"),
    timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
    responseStyle: varchar("response_style", { length: 64 }).notNull().default("professional"),

    systemInstructions: text("system_instructions"),

    defaultTextModel: varchar("default_text_model", { length: 128 }),
    defaultVisionModel: varchar("default_vision_model", { length: 128 }),
    defaultImageModel: varchar("default_image_model", { length: 128 }),
    defaultTranscriptionModel: varchar("default_transcription_model", { length: 128 }),
    defaultTtsModel: varchar("default_tts_model", { length: 128 }),
    defaultTtsVoice: varchar("default_tts_voice", { length: 64 }),
    defaultEmbeddingModel: varchar("default_embedding_model", { length: 128 })
      .notNull()
      .default("text-embedding-3-small"),
    defaultEmbeddingDimensions: integer("default_embedding_dimensions")
      .notNull()
      .default(EMBEDDING_DIMENSIONS),

    allowImageGeneration: boolean("allow_image_generation").notNull().default(true),
    allowImageAnalysis: boolean("allow_image_analysis").notNull().default(true),
    allowAudioTranscription: boolean("allow_audio_transcription").notNull().default(true),
    allowAudioGeneration: boolean("allow_audio_generation").notNull().default(true),
    allowSemanticPromptSearch: boolean("allow_semantic_prompt_search").notNull().default(true),

    isDefault: boolean("is_default").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),

    metadataJson: jsonb("metadata_json"),

    ...timestamps
  },
  (table) => ({
    workspaceAgentKeyUnique: uniqueIndex("agent_configs_workspace_key_unique").on(
      table.workspaceId,
      table.key
    ),
    workspaceIndex: index("agent_configs_workspace_idx").on(table.workspaceId),
    workspaceActiveIndex: index("agent_configs_workspace_active_idx").on(
      table.workspaceId,
      table.isActive
    ),
    workspaceDefaultIndex: index("agent_configs_workspace_default_idx").on(
      table.workspaceId,
      table.isDefault
    )
  })
);

export const workspaceSettings = pgTable(
  "workspace_settings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => slackWorkspaces.id, { onDelete: "cascade" }),

    defaultLanguage: varchar("default_language", { length: 32 }).notNull().default("en-US"),
    timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
    responseStyle: varchar("response_style", { length: 64 }).notNull().default("professional"),

    defaultTextModel: varchar("default_text_model", { length: 128 }),
    defaultVisionModel: varchar("default_vision_model", { length: 128 }),
    defaultImageModel: varchar("default_image_model", { length: 128 }),
    defaultTranscriptionModel: varchar("default_transcription_model", { length: 128 }),
    defaultTtsModel: varchar("default_tts_model", { length: 128 }),
    defaultTtsVoice: varchar("default_tts_voice", { length: 64 }),
    defaultEmbeddingModel: varchar("default_embedding_model", { length: 128 })
      .notNull()
      .default("text-embedding-3-small"),
    defaultEmbeddingDimensions: integer("default_embedding_dimensions")
      .notNull()
      .default(EMBEDDING_DIMENSIONS),

    allowImageGeneration: boolean("allow_image_generation").notNull().default(true),
    allowImageAnalysis: boolean("allow_image_analysis").notNull().default(true),
    allowAudioTranscription: boolean("allow_audio_transcription").notNull().default(true),
    allowAudioGeneration: boolean("allow_audio_generation").notNull().default(true),
    allowSemanticPromptSearch: boolean("allow_semantic_prompt_search").notNull().default(true),

    metadataJson: jsonb("metadata_json"),
    ...timestamps
  },
  (table) => ({
    workspaceUnique: uniqueIndex("workspace_settings_workspace_unique").on(table.workspaceId)
  })
);

export const workspacePrompts = pgTable(
  "workspace_prompts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => slackWorkspaces.id, { onDelete: "cascade" }),

    agentConfigId: uuid("agent_config_id").references(() => agentConfigs.id, {
      onDelete: "set null"
    }),

    key: varchar("key", { length: 128 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    content: text("content").notNull(),

    promptType: varchar("prompt_type", { length: 64 }).notNull().default("custom"),
    scope: varchar("scope", { length: 64 }).notNull().default("slack"),
    language: varchar("language", { length: 32 }).notNull().default("en-US"),

    triggerTermsJson: jsonb("trigger_terms_json"),
    metadataJson: jsonb("metadata_json"),

    priority: integer("priority").notNull().default(100),
    isDefault: boolean("is_default").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),

    lastIndexedAt: timestamp("last_indexed_at", { withTimezone: true }),
    contentHash: varchar("content_hash", { length: 128 }),

    ...timestamps
  },
  (table) => ({
    workspacePromptKeyUnique: uniqueIndex("workspace_prompts_workspace_key_unique").on(
      table.workspaceId,
      table.key
    ),
    workspaceAgentIndex: index("workspace_prompts_workspace_agent_idx").on(
      table.workspaceId,
      table.agentConfigId
    ),
    workspaceActiveIndex: index("workspace_prompts_workspace_active_idx").on(
      table.workspaceId,
      table.isActive
    ),
    workspaceTypeIndex: index("workspace_prompts_workspace_type_idx").on(
      table.workspaceId,
      table.promptType
    ),
    workspaceScopeIndex: index("workspace_prompts_workspace_scope_idx").on(
      table.workspaceId,
      table.scope
    ),
    contentHashIndex: index("workspace_prompts_content_hash_idx").on(table.contentHash)
  })
);

export const workspaceVectorIndexes = pgTable(
  "workspace_vector_indexes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => slackWorkspaces.id, { onDelete: "cascade" }),

    sourceType: varchar("source_type", { length: 64 }).notNull().default("prompts"),
    scope: varchar("scope", { length: 64 }).notNull().default("slack"),

    storageMode: varchar("storage_mode", { length: 64 }).notNull().default("pgvector"),
    embeddingModel: varchar("embedding_model", { length: 128 })
      .notNull()
      .default("text-embedding-3-small"),
    dimensions: integer("dimensions").notNull().default(EMBEDDING_DIMENSIONS),
    indexVersion: varchar("index_version", { length: 128 }).notNull().default("v1-pgvector-prompts"),

    indexFilePath: text("index_file_path"),
    metadataFilePath: text("metadata_file_path"),

    totalDocuments: integer("total_documents").notNull().default(0),
    totalChunks: integer("total_chunks").notNull().default(0),

    checksum: varchar("checksum", { length: 128 }),
    status: varchar("status", { length: 32 }).notNull().default("pending"),
    errorMessage: text("error_message"),
    lastBuiltAt: timestamp("last_built_at", { withTimezone: true }),

    metadataJson: jsonb("metadata_json"),
    ...timestamps
  },
  (table) => ({
    workspaceSourceScopeUnique: uniqueIndex("workspace_vector_indexes_workspace_source_scope_unique").on(
      table.workspaceId,
      table.sourceType,
      table.scope
    ),
    workspaceStatusIndex: index("workspace_vector_indexes_workspace_status_idx").on(
      table.workspaceId,
      table.status
    ),
    workspaceVersionIndex: index("workspace_vector_indexes_workspace_version_idx").on(
      table.workspaceId,
      table.indexVersion
    )
  })
);

export const workspacePromptEmbeddings = pgTable(
  "workspace_prompt_embeddings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => slackWorkspaces.id, { onDelete: "cascade" }),
    promptId: uuid("prompt_id")
      .notNull()
      .references(() => workspacePrompts.id, { onDelete: "cascade" }),
    vectorIndexId: uuid("vector_index_id").references(() => workspaceVectorIndexes.id, {
      onDelete: "set null"
    }),

    promptKey: varchar("prompt_key", { length: 128 }).notNull(),
    chunkIndex: integer("chunk_index").notNull().default(0),
    chunkContent: text("chunk_content").notNull(),

    embeddingModel: varchar("embedding_model", { length: 128 })
      .notNull()
      .default("text-embedding-3-small"),
    dimensions: integer("dimensions").notNull().default(EMBEDDING_DIMENSIONS),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }).notNull(),

    sourceHash: varchar("source_hash", { length: 128 }),
    contentHash: varchar("content_hash", { length: 128 }),
    metadataJson: jsonb("metadata_json"),

    ...timestamps
  },
  (table) => ({
    workspacePromptChunkUnique: uniqueIndex("workspace_prompt_embeddings_prompt_chunk_model_unique").on(
      table.promptId,
      table.chunkIndex,
      table.embeddingModel
    ),
    workspaceIndex: index("workspace_prompt_embeddings_workspace_idx").on(table.workspaceId),
    promptIndex: index("workspace_prompt_embeddings_prompt_idx").on(table.promptId),
    vectorIndexIndex: index("workspace_prompt_embeddings_vector_index_idx").on(table.vectorIndexId),
    contentHashIndex: index("workspace_prompt_embeddings_content_hash_idx").on(table.contentHash),
    embeddingCosineIndex: index("workspace_prompt_embeddings_embedding_hnsw_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops")
    )
  })
);

export const userPreferences = pgTable(
  "user_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => slackWorkspaces.id, { onDelete: "cascade" }),

    slackUserId: varchar("slack_user_id", { length: 64 }).notNull(),

    preferredLanguage: varchar("preferred_language", { length: 32 }),
    timezone: varchar("timezone", { length: 64 }),
    responseStyle: varchar("response_style", { length: 64 }),

    allowDirectMessages: boolean("allow_direct_messages").notNull().default(true),
    metadataJson: jsonb("metadata_json"),

    ...timestamps
  },
  (table) => ({
    workspaceUserPreferenceUnique: uniqueIndex("user_preferences_workspace_user_unique").on(
      table.workspaceId,
      table.slackUserId
    ),
    workspaceIndex: index("user_preferences_workspace_idx").on(table.workspaceId),
    slackUserIndex: index("user_preferences_slack_user_idx").on(table.slackUserId)
  })
);

export const slackEvents = pgTable(
  "slack_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").references(() => slackWorkspaces.id, { onDelete: "set null" }),
    slackEventId: varchar("slack_event_id", { length: 128 }),
    teamId: varchar("team_id", { length: 64 }),
    eventType: varchar("event_type", { length: 128 }).notNull(),
    payloadJson: jsonb("payload_json").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    slackEventUnique: uniqueIndex("slack_events_slack_event_id_unique").on(table.slackEventId),
    teamIndex: index("slack_events_team_idx").on(table.teamId),
    eventTypeIndex: index("slack_events_event_type_idx").on(table.eventType)
  })
);

export const slackCommands = pgTable(
  "slack_commands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").references(() => slackWorkspaces.id, { onDelete: "set null" }),
    teamId: varchar("team_id", { length: 64 }).notNull(),
    channelId: varchar("channel_id", { length: 64 }).notNull(),
    userId: varchar("user_id", { length: 64 }).notNull(),
    command: varchar("command", { length: 128 }).notNull(),
    text: text("text"),
    payloadJson: jsonb("payload_json").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    teamCommandIndex: index("slack_commands_team_command_idx").on(table.teamId, table.command),
    workspaceIndex: index("slack_commands_workspace_idx").on(table.workspaceId),
    createdAtIndex: index("slack_commands_created_at_idx").on(table.createdAt)
  })
);

export const aiJobs = pgTable(
  "ai_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").references(() => slackWorkspaces.id, { onDelete: "set null" }),
    type: varchar("type", { length: 128 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("queued"),
    inputJson: jsonb("input_json").notNull(),
    outputJson: jsonb("output_json"),
    errorMessage: text("error_message"),
    attempts: integer("attempts").notNull().default(0),
    ...timestamps
  },
  (table) => ({
    statusIndex: index("ai_jobs_status_idx").on(table.status),
    typeIndex: index("ai_jobs_type_idx").on(table.type),
    workspaceStatusIndex: index("ai_jobs_workspace_status_idx").on(table.workspaceId, table.status)
  })
);

export const workflowOutputs = pgTable(
  "workflow_outputs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").references(() => slackWorkspaces.id, { onDelete: "set null" }),
    jobId: uuid("job_id").references(() => aiJobs.id, { onDelete: "set null" }),
    type: varchar("type", { length: 128 }).notNull(),
    title: varchar("title", { length: 255 }),
    content: text("content").notNull(),
    metadataJson: jsonb("metadata_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    typeIndex: index("workflow_outputs_type_idx").on(table.type),
    workspaceIndex: index("workflow_outputs_workspace_idx").on(table.workspaceId),
    jobIndex: index("workflow_outputs_job_idx").on(table.jobId)
  })
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id").references(() => slackWorkspaces.id, { onDelete: "set null" }),
    actorType: varchar("actor_type", { length: 64 }).notNull(),
    actorId: varchar("actor_id", { length: 128 }),
    action: varchar("action", { length: 128 }).notNull(),
    metadataJson: jsonb("metadata_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    actionIndex: index("audit_logs_action_idx").on(table.action),
    workspaceIndex: index("audit_logs_workspace_idx").on(table.workspaceId),
    actorIndex: index("audit_logs_actor_idx").on(table.actorType, table.actorId)
  })
);

export const appUsersRelations = relations(appUsers, ({ many }) => ({
  sessions: many(appUserSessions),
  workspaceMemberships: many(workspaceMembers)
}));

export const appUserSessionsRelations = relations(appUserSessions, ({ one }) => ({
  user: one(appUsers, {
    fields: [appUserSessions.userId],
    references: [appUsers.id]
  })
}));

export const slackWorkspacesRelations = relations(slackWorkspaces, ({ many, one }) => ({
  members: many(workspaceMembers),
  users: many(slackUsers),
  channels: many(slackChannels),
  settings: one(workspaceSettings),
  agentConfigs: many(agentConfigs),
  prompts: many(workspacePrompts),
  userPreferences: many(userPreferences),
  vectorIndexes: many(workspaceVectorIndexes),
  promptEmbeddings: many(workspacePromptEmbeddings),
  jobs: many(aiJobs),
  events: many(slackEvents),
  workflowOutputs: many(workflowOutputs),
  auditLogs: many(auditLogs)
}));

export const workspaceMembersRelations = relations(workspaceMembers, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [workspaceMembers.workspaceId],
    references: [slackWorkspaces.id]
  }),
  user: one(appUsers, {
    fields: [workspaceMembers.userId],
    references: [appUsers.id]
  })
}));

export const slackUsersRelations = relations(slackUsers, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [slackUsers.workspaceId],
    references: [slackWorkspaces.id]
  })
}));

export const slackChannelsRelations = relations(slackChannels, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [slackChannels.workspaceId],
    references: [slackWorkspaces.id]
  })
}));

export const agentConfigsRelations = relations(agentConfigs, ({ one, many }) => ({
  workspace: one(slackWorkspaces, {
    fields: [agentConfigs.workspaceId],
    references: [slackWorkspaces.id]
  }),
  prompts: many(workspacePrompts)
}));

export const workspaceSettingsRelations = relations(workspaceSettings, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [workspaceSettings.workspaceId],
    references: [slackWorkspaces.id]
  })
}));

export const workspacePromptsRelations = relations(workspacePrompts, ({ one, many }) => ({
  workspace: one(slackWorkspaces, {
    fields: [workspacePrompts.workspaceId],
    references: [slackWorkspaces.id]
  }),
  agentConfig: one(agentConfigs, {
    fields: [workspacePrompts.agentConfigId],
    references: [agentConfigs.id]
  }),
  embeddings: many(workspacePromptEmbeddings)
}));

export const workspaceVectorIndexesRelations = relations(workspaceVectorIndexes, ({ one, many }) => ({
  workspace: one(slackWorkspaces, {
    fields: [workspaceVectorIndexes.workspaceId],
    references: [slackWorkspaces.id]
  }),
  promptEmbeddings: many(workspacePromptEmbeddings)
}));

export const workspacePromptEmbeddingsRelations = relations(workspacePromptEmbeddings, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [workspacePromptEmbeddings.workspaceId],
    references: [slackWorkspaces.id]
  }),
  prompt: one(workspacePrompts, {
    fields: [workspacePromptEmbeddings.promptId],
    references: [workspacePrompts.id]
  }),
  vectorIndex: one(workspaceVectorIndexes, {
    fields: [workspacePromptEmbeddings.vectorIndexId],
    references: [workspaceVectorIndexes.id]
  })
}));

export const userPreferencesRelations = relations(userPreferences, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [userPreferences.workspaceId],
    references: [slackWorkspaces.id]
  })
}));

export const slackEventsRelations = relations(slackEvents, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [slackEvents.workspaceId],
    references: [slackWorkspaces.id]
  })
}));

export const slackCommandsRelations = relations(slackCommands, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [slackCommands.workspaceId],
    references: [slackWorkspaces.id]
  })
}));

export const aiJobsRelations = relations(aiJobs, ({ one, many }) => ({
  workspace: one(slackWorkspaces, {
    fields: [aiJobs.workspaceId],
    references: [slackWorkspaces.id]
  }),
  outputs: many(workflowOutputs)
}));

export const workflowOutputsRelations = relations(workflowOutputs, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [workflowOutputs.workspaceId],
    references: [slackWorkspaces.id]
  }),
  job: one(aiJobs, {
    fields: [workflowOutputs.jobId],
    references: [aiJobs.id]
  })
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  workspace: one(slackWorkspaces, {
    fields: [auditLogs.workspaceId],
    references: [slackWorkspaces.id]
  })
}));

export type AppUser = typeof appUsers.$inferSelect;
export type NewAppUser = typeof appUsers.$inferInsert;

export type AppUserSession = typeof appUserSessions.$inferSelect;
export type NewAppUserSession = typeof appUserSessions.$inferInsert;

export type SlackWorkspace = typeof slackWorkspaces.$inferSelect;
export type NewSlackWorkspace = typeof slackWorkspaces.$inferInsert;

export type WorkspaceMember = typeof workspaceMembers.$inferSelect;
export type NewWorkspaceMember = typeof workspaceMembers.$inferInsert;

export type SlackUser = typeof slackUsers.$inferSelect;
export type NewSlackUser = typeof slackUsers.$inferInsert;

export type SlackChannel = typeof slackChannels.$inferSelect;
export type NewSlackChannel = typeof slackChannels.$inferInsert;

export type AgentConfig = typeof agentConfigs.$inferSelect;
export type NewAgentConfig = typeof agentConfigs.$inferInsert;

export type WorkspaceSetting = typeof workspaceSettings.$inferSelect;
export type NewWorkspaceSetting = typeof workspaceSettings.$inferInsert;

export type WorkspacePrompt = typeof workspacePrompts.$inferSelect;
export type NewWorkspacePrompt = typeof workspacePrompts.$inferInsert;

export type WorkspaceVectorIndex = typeof workspaceVectorIndexes.$inferSelect;
export type NewWorkspaceVectorIndex = typeof workspaceVectorIndexes.$inferInsert;

export type WorkspacePromptEmbedding = typeof workspacePromptEmbeddings.$inferSelect;
export type NewWorkspacePromptEmbedding = typeof workspacePromptEmbeddings.$inferInsert;

export type UserPreference = typeof userPreferences.$inferSelect;
export type NewUserPreference = typeof userPreferences.$inferInsert;

export type SlackEvent = typeof slackEvents.$inferSelect;
export type NewSlackEvent = typeof slackEvents.$inferInsert;

export type SlackCommand = typeof slackCommands.$inferSelect;
export type NewSlackCommand = typeof slackCommands.$inferInsert;

export type AiJob = typeof aiJobs.$inferSelect;
export type NewAiJob = typeof aiJobs.$inferInsert;

export type WorkflowOutput = typeof workflowOutputs.$inferSelect;
export type NewWorkflowOutput = typeof workflowOutputs.$inferInsert;

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;