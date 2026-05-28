import { eq } from "drizzle-orm";
import { env } from "../../config/env";
import { getDb } from "../client";
import {
  workspaceSettings,
  type NewWorkspaceSetting,
  type WorkspaceSetting
} from "../schema";

export type WorkspaceSettingsData = {
  defaultLanguage?: string;
  timezone?: string;
  responseStyle?: string;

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

  metadataJson?: unknown | null;
};

export type CreateWorkspaceSettingsInput = WorkspaceSettingsData & {
  workspaceId: string;
};

export type UpdateWorkspaceSettingsInput = WorkspaceSettingsData;

export async function findWorkspaceSettingsByWorkspaceId(input: {
  workspaceId: string;
}): Promise<WorkspaceSetting | null> {
  const db = getDb();

  const [settings] = await db
    .select()
    .from(workspaceSettings)
    .where(eq(workspaceSettings.workspaceId, input.workspaceId))
    .limit(1);

  return settings ?? null;
}

export async function createWorkspaceSettings(
  input: CreateWorkspaceSettingsInput
): Promise<WorkspaceSetting> {
  const db = getDb();
  const values = buildNewWorkspaceSettings(input);

  const [settings] = await db.insert(workspaceSettings).values(values).returning();

  if (!settings) {
    throw new Error("Failed to create workspace settings.");
  }

  return settings;
}

export async function upsertWorkspaceSettings(
  input: CreateWorkspaceSettingsInput
): Promise<WorkspaceSetting> {
  const db = getDb();
  const values = buildNewWorkspaceSettings(input);
  const now = new Date();

  const [settings] = await db
    .insert(workspaceSettings)
    .values(values)
    .onConflictDoUpdate({
      target: workspaceSettings.workspaceId,
      set: {
        defaultLanguage: values.defaultLanguage,
        timezone: values.timezone,
        responseStyle: values.responseStyle,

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

        metadataJson: values.metadataJson,
        updatedAt: now
      }
    })
    .returning();

  if (!settings) {
    throw new Error("Failed to upsert workspace settings.");
  }

  return settings;
}

export async function ensureWorkspaceSettings(input: {
  workspaceId: string;
  defaults?: WorkspaceSettingsData;
}): Promise<WorkspaceSetting> {
  const existingSettings = await findWorkspaceSettingsByWorkspaceId({
    workspaceId: input.workspaceId
  });

  if (existingSettings) {
    return existingSettings;
  }

  return createWorkspaceSettings({
    workspaceId: input.workspaceId,
    ...input.defaults
  });
}

export async function updateWorkspaceSettings(input: {
  workspaceId: string;
  data: UpdateWorkspaceSettingsInput;
}): Promise<WorkspaceSetting | null> {
  const db = getDb();
  const values = buildWorkspaceSettingsPatch(input.data);

  if (Object.keys(values).length === 0) {
    return findWorkspaceSettingsByWorkspaceId({
      workspaceId: input.workspaceId
    });
  }

  values.updatedAt = new Date();

  const [settings] = await db
    .update(workspaceSettings)
    .set(values)
    .where(eq(workspaceSettings.workspaceId, input.workspaceId))
    .returning();

  return settings ?? null;
}

export async function deleteWorkspaceSettings(input: { workspaceId: string }): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(workspaceSettings)
    .where(eq(workspaceSettings.workspaceId, input.workspaceId))
    .returning({ id: workspaceSettings.id });

  return deleted.length > 0;
}

function buildNewWorkspaceSettings(input: CreateWorkspaceSettingsInput): NewWorkspaceSetting {
  return {
    workspaceId: input.workspaceId,

    defaultLanguage: normalizeOptionalText(input.defaultLanguage) ?? env.AI_DEFAULT_LANGUAGE,
    timezone: normalizeOptionalText(input.timezone) ?? "UTC",
    responseStyle: normalizeOptionalText(input.responseStyle) ?? "professional",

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
    defaultEmbeddingDimensions:
      input.defaultEmbeddingDimensions ?? env.OPENAI_EMBEDDING_DIMENSIONS,

    allowImageGeneration: input.allowImageGeneration ?? env.AI_ALLOW_IMAGE_GENERATION,
    allowImageAnalysis: input.allowImageAnalysis ?? env.AI_ALLOW_IMAGE_ANALYSIS,
    allowAudioTranscription:
      input.allowAudioTranscription ?? env.AI_ALLOW_AUDIO_TRANSCRIPTION,
    allowAudioGeneration: input.allowAudioGeneration ?? env.AI_ALLOW_AUDIO_GENERATION,
    allowSemanticPromptSearch:
      input.allowSemanticPromptSearch ?? env.AI_ALLOW_SEMANTIC_PROMPT_SEARCH,

    metadataJson: input.metadataJson ?? null
  };
}

function buildWorkspaceSettingsPatch(
  input: UpdateWorkspaceSettingsInput
): Partial<NewWorkspaceSetting> {
  const values: Partial<NewWorkspaceSetting> = {};

  if (input.defaultLanguage !== undefined) {
    values.defaultLanguage = normalizeRequiredText(input.defaultLanguage, "defaultLanguage");
  }

  if (input.timezone !== undefined) {
    values.timezone = normalizeRequiredText(input.timezone, "timezone");
  }

  if (input.responseStyle !== undefined) {
    values.responseStyle = normalizeRequiredText(input.responseStyle, "responseStyle");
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

  if ("metadataJson" in input) {
    values.metadataJson = input.metadataJson ?? null;
  }

  return values;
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

  if (value !== 1536) {
    throw new Error("The current pgvector schema expects 1536 embedding dimensions.");
  }

  return value;
}