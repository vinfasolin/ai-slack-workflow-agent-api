import { and, asc, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { env } from "../../config/env";
import { getDb } from "../client";
import { agentConfigs, type AgentConfig, type NewAgentConfig } from "../schema";

const EMBEDDING_DIMENSIONS = 1536;

export type AgentConfigData = {
  key?: string;
  name?: string;
  description?: string | null;

  defaultLanguage?: string;
  timezone?: string;
  responseStyle?: string;
  systemInstructions?: string | null;

  defaultTextModel?: string | null;
  defaultVisionModel?: string | null;
  defaultImageModel?: string | null;
  defaultTranscriptionModel?: string | null;
  defaultTtsModel?: string | null;
  defaultTtsVoice?: string | null;
  defaultEmbeddingModel?: string;
  defaultEmbeddingDimensions?: number;

  allowImageGeneration?: boolean;
  allowImageAnalysis?: boolean;
  allowAudioTranscription?: boolean;
  allowAudioGeneration?: boolean;
  allowSemanticPromptSearch?: boolean;

  isDefault?: boolean;
  isActive?: boolean;

  metadataJson?: unknown | null;
};

export type CreateAgentConfigInput = AgentConfigData & {
  workspaceId: string;
  key: string;
  name: string;
};

export type UpdateAgentConfigInput = AgentConfigData;

export type ListAgentConfigsInput = {
  workspaceId: string;
  isActive?: boolean;
  isDefault?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
};

export async function findAgentConfigById(input: {
  workspaceId: string;
  agentConfigId: string;
}): Promise<AgentConfig | null> {
  const db = getDb();

  const [agentConfig] = await db
    .select()
    .from(agentConfigs)
    .where(
      and(
        eq(agentConfigs.workspaceId, input.workspaceId),
        eq(agentConfigs.id, input.agentConfigId)
      )
    )
    .limit(1);

  return agentConfig ?? null;
}

export async function findAgentConfigByKey(input: {
  workspaceId: string;
  key: string;
}): Promise<AgentConfig | null> {
  const db = getDb();

  const [agentConfig] = await db
    .select()
    .from(agentConfigs)
    .where(
      and(
        eq(agentConfigs.workspaceId, input.workspaceId),
        eq(agentConfigs.key, normalizeKey(input.key))
      )
    )
    .limit(1);

  return agentConfig ?? null;
}

export async function findDefaultAgentConfig(input: {
  workspaceId: string;
  activeOnly?: boolean;
}): Promise<AgentConfig | null> {
  const db = getDb();

  const conditions: SQL[] = [
    eq(agentConfigs.workspaceId, input.workspaceId),
    eq(agentConfigs.isDefault, true)
  ];

  if (input.activeOnly !== false) {
    conditions.push(eq(agentConfigs.isActive, true));
  }

  const [agentConfig] = await db
    .select()
    .from(agentConfigs)
    .where(and(...conditions))
    .orderBy(desc(agentConfigs.updatedAt))
    .limit(1);

  return agentConfig ?? null;
}

export async function listAgentConfigs(input: ListAgentConfigsInput): Promise<AgentConfig[]> {
  const db = getDb();

  const conditions: SQL[] = [eq(agentConfigs.workspaceId, input.workspaceId)];

  if (typeof input.isActive === "boolean") {
    conditions.push(eq(agentConfigs.isActive, input.isActive));
  }

  if (typeof input.isDefault === "boolean") {
    conditions.push(eq(agentConfigs.isDefault, input.isDefault));
  }

  const search = input.search?.trim();

  if (search) {
    conditions.push(
      or(
        ilike(agentConfigs.key, `%${search}%`),
        ilike(agentConfigs.name, `%${search}%`),
        ilike(agentConfigs.description, `%${search}%`),
        ilike(agentConfigs.responseStyle, `%${search}%`),
        ilike(agentConfigs.systemInstructions, `%${search}%`)
      )!
    );
  }

  return db
    .select()
    .from(agentConfigs)
    .where(and(...conditions))
    .orderBy(desc(agentConfigs.isDefault), desc(agentConfigs.createdAt), asc(agentConfigs.name))
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));
}

export async function createAgentConfig(input: CreateAgentConfigInput): Promise<AgentConfig> {
  const db = getDb();
  const values = buildNewAgentConfig(input);

  const [agentConfig] = await db.insert(agentConfigs).values(values).returning();

  if (!agentConfig) {
    throw new Error("Failed to create agent config.");
  }

  if (agentConfig.isDefault) {
    await unsetOtherDefaultAgentConfigs({
      workspaceId: agentConfig.workspaceId,
      agentConfigId: agentConfig.id
    });
  }

  return agentConfig;
}

export async function upsertAgentConfig(input: CreateAgentConfigInput): Promise<AgentConfig> {
  const db = getDb();
  const values = buildNewAgentConfig(input);
  const now = new Date();

  const [agentConfig] = await db
    .insert(agentConfigs)
    .values(values)
    .onConflictDoUpdate({
      target: [agentConfigs.workspaceId, agentConfigs.key],
      set: {
        name: values.name,
        description: values.description,

        defaultLanguage: values.defaultLanguage,
        timezone: values.timezone,
        responseStyle: values.responseStyle,
        systemInstructions: values.systemInstructions,

        defaultTextModel: values.defaultTextModel,
        defaultVisionModel: values.defaultVisionModel,
        defaultImageModel: values.defaultImageModel,
        defaultTranscriptionModel: values.defaultTranscriptionModel,
        defaultTtsModel: values.defaultTtsModel,
        defaultTtsVoice: values.defaultTtsVoice,
        defaultEmbeddingModel: values.defaultEmbeddingModel,
        defaultEmbeddingDimensions: values.defaultEmbeddingDimensions,

        allowImageGeneration: values.allowImageGeneration,
        allowImageAnalysis: values.allowImageAnalysis,
        allowAudioTranscription: values.allowAudioTranscription,
        allowAudioGeneration: values.allowAudioGeneration,
        allowSemanticPromptSearch: values.allowSemanticPromptSearch,

        isDefault: values.isDefault,
        isActive: values.isActive,

        metadataJson: values.metadataJson,
        updatedAt: now
      }
    })
    .returning();

  if (!agentConfig) {
    throw new Error("Failed to upsert agent config.");
  }

  if (agentConfig.isDefault) {
    await unsetOtherDefaultAgentConfigs({
      workspaceId: agentConfig.workspaceId,
      agentConfigId: agentConfig.id
    });
  }

  return agentConfig;
}

export async function ensureAgentConfig(input: CreateAgentConfigInput): Promise<AgentConfig> {
  const existingAgentConfig = await findAgentConfigByKey({
    workspaceId: input.workspaceId,
    key: input.key
  });

  if (existingAgentConfig) {
    return existingAgentConfig;
  }

  return createAgentConfig(input);
}

export async function updateAgentConfig(input: {
  workspaceId: string;
  agentConfigId: string;
  data: UpdateAgentConfigInput;
}): Promise<AgentConfig | null> {
  const db = getDb();
  const values = buildAgentConfigPatch(input.data);

  if (Object.keys(values).length === 0) {
    return findAgentConfigById({
      workspaceId: input.workspaceId,
      agentConfigId: input.agentConfigId
    });
  }

  values.updatedAt = new Date();

  const [agentConfig] = await db
    .update(agentConfigs)
    .set(values)
    .where(
      and(
        eq(agentConfigs.workspaceId, input.workspaceId),
        eq(agentConfigs.id, input.agentConfigId)
      )
    )
    .returning();

  if (!agentConfig) {
    return null;
  }

  if (agentConfig.isDefault) {
    await unsetOtherDefaultAgentConfigs({
      workspaceId: agentConfig.workspaceId,
      agentConfigId: agentConfig.id
    });
  }

  return agentConfig;
}

export async function setDefaultAgentConfig(input: {
  workspaceId: string;
  agentConfigId: string;
}): Promise<AgentConfig | null> {
  const db = getDb();
  const now = new Date();

  await db
    .update(agentConfigs)
    .set({
      isDefault: false,
      updatedAt: now
    })
    .where(eq(agentConfigs.workspaceId, input.workspaceId));

  const [agentConfig] = await db
    .update(agentConfigs)
    .set({
      isDefault: true,
      isActive: true,
      updatedAt: now
    })
    .where(
      and(
        eq(agentConfigs.workspaceId, input.workspaceId),
        eq(agentConfigs.id, input.agentConfigId)
      )
    )
    .returning();

  return agentConfig ?? null;
}

export async function activateAgentConfig(input: {
  workspaceId: string;
  agentConfigId: string;
}): Promise<AgentConfig | null> {
  return updateAgentConfig({
    workspaceId: input.workspaceId,
    agentConfigId: input.agentConfigId,
    data: {
      isActive: true
    }
  });
}

export async function deactivateAgentConfig(input: {
  workspaceId: string;
  agentConfigId: string;
}): Promise<AgentConfig | null> {
  return updateAgentConfig({
    workspaceId: input.workspaceId,
    agentConfigId: input.agentConfigId,
    data: {
      isActive: false
    }
  });
}

export async function deleteAgentConfig(input: {
  workspaceId: string;
  agentConfigId: string;
}): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(agentConfigs)
    .where(
      and(
        eq(agentConfigs.workspaceId, input.workspaceId),
        eq(agentConfigs.id, input.agentConfigId)
      )
    )
    .returning({ id: agentConfigs.id });

  return deleted.length > 0;
}

export async function deleteAgentConfigsByWorkspace(input: {
  workspaceId: string;
}): Promise<number> {
  const db = getDb();

  const deleted = await db
    .delete(agentConfigs)
    .where(eq(agentConfigs.workspaceId, input.workspaceId))
    .returning({ id: agentConfigs.id });

  return deleted.length;
}

async function unsetOtherDefaultAgentConfigs(input: {
  workspaceId: string;
  agentConfigId: string;
}): Promise<void> {
  const db = getDb();

  const existingDefaults = await db
    .select({
      id: agentConfigs.id
    })
    .from(agentConfigs)
    .where(and(eq(agentConfigs.workspaceId, input.workspaceId), eq(agentConfigs.isDefault, true)));

  for (const existingDefault of existingDefaults) {
    if (existingDefault.id === input.agentConfigId) {
      continue;
    }

    await db
      .update(agentConfigs)
      .set({
        isDefault: false,
        updatedAt: new Date()
      })
      .where(eq(agentConfigs.id, existingDefault.id));
  }
}

function buildNewAgentConfig(input: CreateAgentConfigInput): NewAgentConfig {
  return {
    workspaceId: normalizeRequiredText(input.workspaceId, "workspaceId"),
    key: normalizeKey(input.key),
    name: normalizeRequiredText(input.name, "name"),
    description: normalizeNullableText(input.description),

    defaultLanguage: normalizeOptionalText(input.defaultLanguage) ?? env.AI_DEFAULT_LANGUAGE,
    timezone: normalizeOptionalText(input.timezone) ?? "UTC",
    responseStyle: normalizeOptionalText(input.responseStyle) ?? "professional",
    systemInstructions: normalizeNullableText(input.systemInstructions),

    defaultTextModel: normalizeNullableText(input.defaultTextModel ?? env.OPENAI_TEXT_MODEL),
    defaultVisionModel: normalizeNullableText(input.defaultVisionModel ?? env.OPENAI_VISION_MODEL),
    defaultImageModel: normalizeNullableText(input.defaultImageModel ?? env.OPENAI_IMAGE_MODEL),
    defaultTranscriptionModel: normalizeNullableText(
      input.defaultTranscriptionModel ?? env.OPENAI_TRANSCRIPTION_MODEL
    ),
    defaultTtsModel: normalizeNullableText(input.defaultTtsModel ?? env.OPENAI_TTS_MODEL),
    defaultTtsVoice: normalizeNullableText(input.defaultTtsVoice ?? env.OPENAI_TTS_VOICE),
    defaultEmbeddingModel:
      normalizeOptionalText(input.defaultEmbeddingModel) ?? env.OPENAI_EMBEDDING_MODEL,
    defaultEmbeddingDimensions: normalizeEmbeddingDimensions(
      input.defaultEmbeddingDimensions ?? env.OPENAI_EMBEDDING_DIMENSIONS
    ),

    allowImageGeneration: input.allowImageGeneration ?? env.AI_ALLOW_IMAGE_GENERATION,
    allowImageAnalysis: input.allowImageAnalysis ?? env.AI_ALLOW_IMAGE_ANALYSIS,
    allowAudioTranscription: input.allowAudioTranscription ?? env.AI_ALLOW_AUDIO_TRANSCRIPTION,
    allowAudioGeneration: input.allowAudioGeneration ?? env.AI_ALLOW_AUDIO_GENERATION,
    allowSemanticPromptSearch:
      input.allowSemanticPromptSearch ?? env.AI_ALLOW_SEMANTIC_PROMPT_SEARCH,

    isDefault: input.isDefault ?? false,
    isActive: input.isActive ?? true,

    metadataJson: input.metadataJson ?? null
  };
}

function buildAgentConfigPatch(input: UpdateAgentConfigInput): Partial<NewAgentConfig> {
  const values: Partial<NewAgentConfig> = {};

  if (input.key !== undefined) {
    values.key = normalizeKey(input.key);
  }

  if (input.name !== undefined) {
    values.name = normalizeRequiredText(input.name, "name");
  }

  if (input.description !== undefined) {
    values.description = normalizeNullableText(input.description);
  }

  if (input.defaultLanguage !== undefined) {
    values.defaultLanguage = normalizeRequiredText(input.defaultLanguage, "defaultLanguage");
  }

  if (input.timezone !== undefined) {
    values.timezone = normalizeRequiredText(input.timezone, "timezone");
  }

  if (input.responseStyle !== undefined) {
    values.responseStyle = normalizeRequiredText(input.responseStyle, "responseStyle");
  }

  if (input.systemInstructions !== undefined) {
    values.systemInstructions = normalizeNullableText(input.systemInstructions);
  }

  if (input.defaultTextModel !== undefined) {
    values.defaultTextModel = normalizeNullableText(input.defaultTextModel);
  }

  if (input.defaultVisionModel !== undefined) {
    values.defaultVisionModel = normalizeNullableText(input.defaultVisionModel);
  }

  if (input.defaultImageModel !== undefined) {
    values.defaultImageModel = normalizeNullableText(input.defaultImageModel);
  }

  if (input.defaultTranscriptionModel !== undefined) {
    values.defaultTranscriptionModel = normalizeNullableText(input.defaultTranscriptionModel);
  }

  if (input.defaultTtsModel !== undefined) {
    values.defaultTtsModel = normalizeNullableText(input.defaultTtsModel);
  }

  if (input.defaultTtsVoice !== undefined) {
    values.defaultTtsVoice = normalizeNullableText(input.defaultTtsVoice);
  }

  if (input.defaultEmbeddingModel !== undefined) {
    values.defaultEmbeddingModel = normalizeRequiredText(
      input.defaultEmbeddingModel,
      "defaultEmbeddingModel"
    );
  }

  if (input.defaultEmbeddingDimensions !== undefined) {
    values.defaultEmbeddingDimensions = normalizeEmbeddingDimensions(
      input.defaultEmbeddingDimensions
    );
  }

  if (input.allowImageGeneration !== undefined) {
    values.allowImageGeneration = input.allowImageGeneration;
  }

  if (input.allowImageAnalysis !== undefined) {
    values.allowImageAnalysis = input.allowImageAnalysis;
  }

  if (input.allowAudioTranscription !== undefined) {
    values.allowAudioTranscription = input.allowAudioTranscription;
  }

  if (input.allowAudioGeneration !== undefined) {
    values.allowAudioGeneration = input.allowAudioGeneration;
  }

  if (input.allowSemanticPromptSearch !== undefined) {
    values.allowSemanticPromptSearch = input.allowSemanticPromptSearch;
  }

  if (input.isDefault !== undefined) {
    values.isDefault = input.isDefault;
  }

  if (input.isActive !== undefined) {
    values.isActive = input.isActive;
  }

  if ("metadataJson" in input) {
    values.metadataJson = input.metadataJson ?? null;
  }

  return values;
}

function normalizeKey(value: string): string {
  const key = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!key) {
    throw new Error("key is required.");
  }

  if (key.length > 128) {
    throw new Error("key must have at most 128 characters.");
  }

  return key;
}

function normalizeRequiredText(value: string, fieldName: string): string {
  const trimmed = value.trim();

  if (!trimmed) {
    throw new Error(`${fieldName} is required.`);
  }

  return trimmed;
}

function normalizeOptionalText(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeNullableText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function normalizeEmbeddingDimensions(value: number): number {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error("defaultEmbeddingDimensions must be a positive integer.");
  }

  if (value !== EMBEDDING_DIMENSIONS) {
    throw new Error(`The current pgvector schema expects ${EMBEDDING_DIMENSIONS} dimensions.`);
  }

  return value;
}

function normalizeLimit(value: number | undefined): number {
  if (!value) {
    return 50;
  }

  return Math.min(Math.max(value, 1), 200);
}

function normalizeOffset(value: number | undefined): number {
  if (!value) {
    return 0;
  }

  return Math.max(value, 0);
}