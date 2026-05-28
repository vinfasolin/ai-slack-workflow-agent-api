import { and, asc, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { createHash } from "node:crypto";
import { getDb } from "../client";
import {
  workspacePrompts,
  type NewWorkspacePrompt,
  type WorkspacePrompt
} from "../schema";

export type ListWorkspacePromptsInput = {
  workspaceId: string;
  agentConfigId?: string | null;
  isActive?: boolean;
  promptType?: string;
  scope?: string;
  language?: string;
  search?: string;
  limit?: number;
  offset?: number;
};

export type CreateWorkspacePromptInput = {
  workspaceId: string;
  agentConfigId?: string | null;
  key: string;
  title: string;
  content: string;
  description?: string | null;
  promptType?: string;
  scope?: string;
  language?: string;
  triggerTermsJson?: unknown;
  metadataJson?: unknown;
  priority?: number;
  isDefault?: boolean;
  isActive?: boolean;
  contentHash?: string;
};

export type UpdateWorkspacePromptInput = {
  agentConfigId?: string | null;
  key?: string;
  title?: string;
  content?: string;
  description?: string | null;
  promptType?: string;
  scope?: string;
  language?: string;
  triggerTermsJson?: unknown | null;
  metadataJson?: unknown | null;
  priority?: number;
  isDefault?: boolean;
  isActive?: boolean;
  contentHash?: string | null;
};

export type SetDefaultWorkspacePromptInput = {
  workspaceId: string;
  promptId: string;
  agentConfigId?: string | null;
  promptType?: string;
  scope?: string;
  language?: string;
};

export async function findWorkspacePromptById(input: {
  workspaceId: string;
  promptId: string;
}): Promise<WorkspacePrompt | null> {
  const db = getDb();

  const [prompt] = await db
    .select()
    .from(workspacePrompts)
    .where(
      and(
        eq(workspacePrompts.workspaceId, input.workspaceId),
        eq(workspacePrompts.id, input.promptId)
      )
    )
    .limit(1);

  return prompt ?? null;
}

export async function findWorkspacePromptByKey(input: {
  workspaceId: string;
  key: string;
}): Promise<WorkspacePrompt | null> {
  const db = getDb();

  const [prompt] = await db
    .select()
    .from(workspacePrompts)
    .where(
      and(
        eq(workspacePrompts.workspaceId, input.workspaceId),
        eq(workspacePrompts.key, normalizeRequiredText(input.key, "key"))
      )
    )
    .limit(1);

  return prompt ?? null;
}

export async function listWorkspacePrompts(
  input: ListWorkspacePromptsInput
): Promise<WorkspacePrompt[]> {
  const db = getDb();

  const conditions: SQL[] = [eq(workspacePrompts.workspaceId, input.workspaceId)];

  if (input.agentConfigId !== undefined) {
    conditions.push(buildAgentConfigCondition(input.agentConfigId));
  }

  if (typeof input.isActive === "boolean") {
    conditions.push(eq(workspacePrompts.isActive, input.isActive));
  }

  if (input.promptType) {
    conditions.push(eq(workspacePrompts.promptType, input.promptType.trim()));
  }

  if (input.scope) {
    conditions.push(eq(workspacePrompts.scope, input.scope.trim()));
  }

  if (input.language) {
    conditions.push(eq(workspacePrompts.language, input.language.trim()));
  }

  const search = input.search?.trim();

  if (search) {
    conditions.push(
      or(
        ilike(workspacePrompts.key, `%${search}%`),
        ilike(workspacePrompts.title, `%${search}%`),
        ilike(workspacePrompts.description, `%${search}%`),
        ilike(workspacePrompts.content, `%${search}%`)
      )!
    );
  }

  const limit = normalizeLimit(input.limit);
  const offset = normalizeOffset(input.offset);

  return db
    .select()
    .from(workspacePrompts)
    .where(and(...conditions))
    .orderBy(
      desc(workspacePrompts.isDefault),
      asc(workspacePrompts.priority),
      asc(workspacePrompts.title)
    )
    .limit(limit)
    .offset(offset);
}

export async function listActiveWorkspacePrompts(input: {
  workspaceId: string;
  agentConfigId?: string | null;
  promptType?: string;
  scope?: string;
  language?: string;
  limit?: number;
}): Promise<WorkspacePrompt[]> {
  return listWorkspacePrompts({
    workspaceId: input.workspaceId,
    agentConfigId: input.agentConfigId,
    promptType: input.promptType,
    scope: input.scope,
    language: input.language,
    isActive: true,
    limit: input.limit ?? 100,
    offset: 0
  });
}

export async function listWorkspacePromptsPendingIndexing(input: {
  workspaceId: string;
  agentConfigId?: string | null;
  limit?: number;
}): Promise<WorkspacePrompt[]> {
  const db = getDb();

  const conditions: SQL[] = [
    eq(workspacePrompts.workspaceId, input.workspaceId),
    eq(workspacePrompts.isActive, true),
    isNull(workspacePrompts.lastIndexedAt)
  ];

  if (input.agentConfigId !== undefined) {
    conditions.push(buildAgentConfigCondition(input.agentConfigId));
  }

  return db
    .select()
    .from(workspacePrompts)
    .where(and(...conditions))
    .orderBy(asc(workspacePrompts.priority), asc(workspacePrompts.createdAt))
    .limit(normalizeLimit(input.limit ?? 100));
}

export async function createWorkspacePrompt(
  input: CreateWorkspacePromptInput
): Promise<WorkspacePrompt> {
  const db = getDb();
  const values = buildNewWorkspacePrompt(input);

  const [prompt] = await db.insert(workspacePrompts).values(values).returning();

  if (!prompt) {
    throw new Error("Failed to create workspace prompt.");
  }

  return prompt;
}

export async function upsertWorkspacePrompt(
  input: CreateWorkspacePromptInput
): Promise<WorkspacePrompt> {
  const db = getDb();
  const values = buildNewWorkspacePrompt(input);
  const now = new Date();

  const [prompt] = await db
    .insert(workspacePrompts)
    .values(values)
    .onConflictDoUpdate({
      target: [workspacePrompts.workspaceId, workspacePrompts.key],
      set: {
        agentConfigId: values.agentConfigId,
        title: values.title,
        description: values.description,
        content: values.content,
        promptType: values.promptType,
        scope: values.scope,
        language: values.language,
        triggerTermsJson: values.triggerTermsJson,
        metadataJson: values.metadataJson,
        priority: values.priority,
        isDefault: values.isDefault,
        isActive: values.isActive,
        contentHash: values.contentHash,
        lastIndexedAt: null,
        updatedAt: now
      }
    })
    .returning();

  if (!prompt) {
    throw new Error("Failed to upsert workspace prompt.");
  }

  return prompt;
}

export async function updateWorkspacePrompt(input: {
  workspaceId: string;
  promptId: string;
  data: UpdateWorkspacePromptInput;
}): Promise<WorkspacePrompt | null> {
  const db = getDb();
  const values: Partial<NewWorkspacePrompt> = {};

  if (input.data.agentConfigId !== undefined) {
    values.agentConfigId = normalizeNullableText(input.data.agentConfigId);
  }

  if (input.data.key !== undefined) {
    values.key = normalizeRequiredText(input.data.key, "key");
  }

  if (input.data.title !== undefined) {
    values.title = normalizeRequiredText(input.data.title, "title");
  }

  if (input.data.description !== undefined) {
    values.description = normalizeNullableText(input.data.description);
  }

  if (input.data.content !== undefined) {
    const content = normalizeRequiredText(input.data.content, "content");

    values.content = content;
    values.contentHash = normalizeContentHash(input.data.contentHash) ?? hashPromptContent(content);
    values.lastIndexedAt = null;
  } else if (input.data.contentHash !== undefined) {
    values.contentHash = normalizeContentHash(input.data.contentHash);
  }

  if (input.data.promptType !== undefined) {
    values.promptType = normalizeRequiredText(input.data.promptType, "promptType");
  }

  if (input.data.scope !== undefined) {
    values.scope = normalizeRequiredText(input.data.scope, "scope");
  }

  if (input.data.language !== undefined) {
    values.language = normalizeRequiredText(input.data.language, "language");
  }

  if ("triggerTermsJson" in input.data) {
    values.triggerTermsJson = input.data.triggerTermsJson ?? null;
  }

  if ("metadataJson" in input.data) {
    values.metadataJson = input.data.metadataJson ?? null;
  }

  if (input.data.priority !== undefined) {
    values.priority = input.data.priority;
  }

  if (input.data.isDefault !== undefined) {
    values.isDefault = input.data.isDefault;
  }

  if (input.data.isActive !== undefined) {
    values.isActive = input.data.isActive;
  }

  if (Object.keys(values).length === 0) {
    return findWorkspacePromptById({
      workspaceId: input.workspaceId,
      promptId: input.promptId
    });
  }

  values.updatedAt = new Date();

  const [prompt] = await db
    .update(workspacePrompts)
    .set(values)
    .where(
      and(
        eq(workspacePrompts.workspaceId, input.workspaceId),
        eq(workspacePrompts.id, input.promptId)
      )
    )
    .returning();

  return prompt ?? null;
}

export async function markWorkspacePromptIndexed(input: {
  workspaceId: string;
  promptId: string;
  contentHash?: string | null;
  indexedAt?: Date;
}): Promise<WorkspacePrompt | null> {
  const db = getDb();

  const [prompt] = await db
    .update(workspacePrompts)
    .set({
      lastIndexedAt: input.indexedAt ?? new Date(),
      contentHash: normalizeContentHash(input.contentHash),
      updatedAt: new Date()
    })
    .where(
      and(
        eq(workspacePrompts.workspaceId, input.workspaceId),
        eq(workspacePrompts.id, input.promptId)
      )
    )
    .returning();

  return prompt ?? null;
}

export async function setDefaultWorkspacePrompt(
  input: SetDefaultWorkspacePromptInput
): Promise<WorkspacePrompt | null> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [targetPrompt] = await tx
      .select()
      .from(workspacePrompts)
      .where(
        and(
          eq(workspacePrompts.workspaceId, input.workspaceId),
          eq(workspacePrompts.id, input.promptId)
        )
      )
      .limit(1);

    if (!targetPrompt) {
      return null;
    }

    const agentConfigId =
      input.agentConfigId !== undefined
        ? normalizeNullableText(input.agentConfigId)
        : targetPrompt.agentConfigId;

    const promptType = input.promptType?.trim() || targetPrompt.promptType;
    const scope = input.scope?.trim() || targetPrompt.scope;
    const language = input.language?.trim() || targetPrompt.language;
    const now = new Date();

    await tx
      .update(workspacePrompts)
      .set({
        isDefault: false,
        updatedAt: now
      })
      .where(
        and(
          eq(workspacePrompts.workspaceId, input.workspaceId),
          buildAgentConfigCondition(agentConfigId),
          eq(workspacePrompts.promptType, promptType),
          eq(workspacePrompts.scope, scope),
          eq(workspacePrompts.language, language)
        )
      );

    const [updatedPrompt] = await tx
      .update(workspacePrompts)
      .set({
        agentConfigId,
        isDefault: true,
        promptType,
        scope,
        language,
        isActive: true,
        updatedAt: now
      })
      .where(
        and(
          eq(workspacePrompts.workspaceId, input.workspaceId),
          eq(workspacePrompts.id, input.promptId)
        )
      )
      .returning();

    return updatedPrompt ?? null;
  });
}

export async function deactivateWorkspacePrompt(input: {
  workspaceId: string;
  promptId: string;
}): Promise<WorkspacePrompt | null> {
  return updateWorkspacePrompt({
    workspaceId: input.workspaceId,
    promptId: input.promptId,
    data: {
      isActive: false,
      isDefault: false
    }
  });
}

export async function deleteWorkspacePrompt(input: {
  workspaceId: string;
  promptId: string;
}): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(workspacePrompts)
    .where(
      and(
        eq(workspacePrompts.workspaceId, input.workspaceId),
        eq(workspacePrompts.id, input.promptId)
      )
    )
    .returning({ id: workspacePrompts.id });

  return deleted.length > 0;
}

function buildNewWorkspacePrompt(input: CreateWorkspacePromptInput): NewWorkspacePrompt {
  const content = normalizeRequiredText(input.content, "content");

  return {
    workspaceId: input.workspaceId,
    agentConfigId: normalizeNullableText(input.agentConfigId),
    key: normalizeRequiredText(input.key, "key"),
    title: normalizeRequiredText(input.title, "title"),
    description: normalizeNullableText(input.description),
    content,
    promptType: input.promptType?.trim() || "custom",
    scope: input.scope?.trim() || "slack",
    language: input.language?.trim() || "en-US",
    triggerTermsJson: input.triggerTermsJson,
    metadataJson: input.metadataJson,
    priority: input.priority ?? 100,
    isDefault: input.isDefault ?? false,
    isActive: input.isActive ?? true,
    contentHash: normalizeContentHash(input.contentHash) ?? hashPromptContent(content)
  };
}

function buildAgentConfigCondition(agentConfigId: string | null): SQL {
  if (agentConfigId === null) {
    return isNull(workspacePrompts.agentConfigId);
  }

  return eq(workspacePrompts.agentConfigId, normalizeRequiredText(agentConfigId, "agentConfigId"));
}

function normalizeRequiredText(value: string, fieldName: string): string {
  const trimmed = value.trim();

  if (!trimmed) {
    throw new Error(`${fieldName} is required.`);
  }

  return trimmed;
}

function normalizeNullableText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function normalizeContentHash(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function hashPromptContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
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