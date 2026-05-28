import {
  and,
  asc,
  cosineDistance,
  desc,
  eq,
  inArray,
  isNull,
  lte,
  sql,
  type SQL
} from "drizzle-orm";
import { env } from "../../config/env";
import { getDb } from "../client";
import {
  workspacePromptEmbeddings,
  workspacePrompts,
  type NewWorkspacePromptEmbedding,
  type WorkspacePromptEmbedding
} from "../schema";

const DEFAULT_EMBEDDING_MODEL = "text-embedding-3-small";
const DEFAULT_EMBEDDING_DIMENSIONS = 1536;

export type WorkspacePromptEmbeddingChunkInput = {
  chunkIndex: number;
  chunkContent: string;
  embedding: number[];
  sourceHash?: string | null;
  contentHash?: string | null;
  metadataJson?: unknown;
};

export type CreateWorkspacePromptEmbeddingInput = {
  workspaceId: string;
  promptId: string;
  promptKey: string;
  chunkIndex: number;
  chunkContent: string;
  embedding: number[];
  vectorIndexId?: string | null;
  embeddingModel?: string;
  dimensions?: number;
  sourceHash?: string | null;
  contentHash?: string | null;
  metadataJson?: unknown;
};

export type ReplaceWorkspacePromptEmbeddingsInput = {
  workspaceId: string;
  promptId: string;
  promptKey: string;
  vectorIndexId?: string | null;
  embeddingModel?: string;
  dimensions?: number;
  chunks: WorkspacePromptEmbeddingChunkInput[];
};

export type ListWorkspacePromptEmbeddingsInput = {
  workspaceId: string;
  promptId?: string;
  vectorIndexId?: string;
  embeddingModel?: string;
  limit?: number;
  offset?: number;
};

export type SearchWorkspacePromptEmbeddingsInput = {
  workspaceId: string;
  agentConfigId?: string | null;
  embedding: number[];
  embeddingModel?: string;
  dimensions?: number;
  promptType?: string;
  scope?: string;
  language?: string;
  activeOnly?: boolean;
  limit?: number;
  minScore?: number;
};

export type WorkspacePromptEmbeddingSearchResult = {
  id: string;
  workspaceId: string;
  agentConfigId: string | null;
  promptId: string;
  vectorIndexId: string | null;
  promptKey: string;
  promptTitle: string;
  promptType: string;
  scope: string;
  language: string;
  chunkIndex: number;
  chunkContent: string;
  embeddingModel: string;
  dimensions: number;
  sourceHash: string | null;
  contentHash: string | null;
  metadataJson: unknown;
  distance: number;
  score: number;
  createdAt: Date;
  updatedAt: Date;
};

export async function findWorkspacePromptEmbeddingById(input: {
  workspaceId: string;
  embeddingId: string;
}): Promise<WorkspacePromptEmbedding | null> {
  const db = getDb();

  const [embedding] = await db
    .select()
    .from(workspacePromptEmbeddings)
    .where(
      and(
        eq(workspacePromptEmbeddings.workspaceId, input.workspaceId),
        eq(workspacePromptEmbeddings.id, input.embeddingId)
      )
    )
    .limit(1);

  return embedding ?? null;
}

export async function listWorkspacePromptEmbeddings(
  input: ListWorkspacePromptEmbeddingsInput
): Promise<WorkspacePromptEmbedding[]> {
  const db = getDb();

  const conditions: SQL[] = [eq(workspacePromptEmbeddings.workspaceId, input.workspaceId)];

  if (input.promptId) {
    conditions.push(eq(workspacePromptEmbeddings.promptId, input.promptId));
  }

  if (input.vectorIndexId) {
    conditions.push(eq(workspacePromptEmbeddings.vectorIndexId, input.vectorIndexId));
  }

  if (input.embeddingModel) {
    conditions.push(eq(workspacePromptEmbeddings.embeddingModel, input.embeddingModel.trim()));
  }

  return db
    .select()
    .from(workspacePromptEmbeddings)
    .where(and(...conditions))
    .orderBy(
      asc(workspacePromptEmbeddings.promptKey),
      asc(workspacePromptEmbeddings.chunkIndex)
    )
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));
}

export async function createWorkspacePromptEmbedding(
  input: CreateWorkspacePromptEmbeddingInput
): Promise<WorkspacePromptEmbedding> {
  const db = getDb();
  const values = buildNewWorkspacePromptEmbedding(input);

  const [embedding] = await db.insert(workspacePromptEmbeddings).values(values).returning();

  if (!embedding) {
    throw new Error("Failed to create workspace prompt embedding.");
  }

  return embedding;
}

export async function upsertWorkspacePromptEmbedding(
  input: CreateWorkspacePromptEmbeddingInput
): Promise<WorkspacePromptEmbedding> {
  const db = getDb();
  const values = buildNewWorkspacePromptEmbedding(input);
  const now = new Date();

  const [embedding] = await db
    .insert(workspacePromptEmbeddings)
    .values(values)
    .onConflictDoUpdate({
      target: [
        workspacePromptEmbeddings.promptId,
        workspacePromptEmbeddings.chunkIndex,
        workspacePromptEmbeddings.embeddingModel
      ],
      set: {
        workspaceId: values.workspaceId,
        vectorIndexId: values.vectorIndexId,
        promptKey: values.promptKey,
        chunkContent: values.chunkContent,
        dimensions: values.dimensions,
        embedding: values.embedding,
        sourceHash: values.sourceHash,
        contentHash: values.contentHash,
        metadataJson: values.metadataJson,
        updatedAt: now
      }
    })
    .returning();

  if (!embedding) {
    throw new Error("Failed to upsert workspace prompt embedding.");
  }

  return embedding;
}

export async function replaceWorkspacePromptEmbeddings(
  input: ReplaceWorkspacePromptEmbeddingsInput
): Promise<WorkspacePromptEmbedding[]> {
  const db = getDb();

  if (input.chunks.length === 0) {
    throw new Error("At least one embedding chunk is required.");
  }

  const embeddingModel = normalizeEmbeddingModel(input.embeddingModel);
  const dimensions = normalizeDimensions(input.dimensions);

  const values = input.chunks.map((chunk) =>
    buildNewWorkspacePromptEmbedding({
      workspaceId: input.workspaceId,
      promptId: input.promptId,
      promptKey: input.promptKey,
      vectorIndexId: input.vectorIndexId,
      embeddingModel,
      dimensions,
      chunkIndex: chunk.chunkIndex,
      chunkContent: chunk.chunkContent,
      embedding: chunk.embedding,
      sourceHash: chunk.sourceHash,
      contentHash: chunk.contentHash,
      metadataJson: chunk.metadataJson
    })
  );

  return db.transaction(async (tx) => {
    await tx
      .delete(workspacePromptEmbeddings)
      .where(
        and(
          eq(workspacePromptEmbeddings.workspaceId, input.workspaceId),
          eq(workspacePromptEmbeddings.promptId, input.promptId),
          eq(workspacePromptEmbeddings.embeddingModel, embeddingModel)
        )
      );

    return tx.insert(workspacePromptEmbeddings).values(values).returning();
  });
}

export async function searchWorkspacePromptEmbeddings(
  input: SearchWorkspacePromptEmbeddingsInput
): Promise<WorkspacePromptEmbeddingSearchResult[]> {
  const db = getDb();

  const embeddingModel = normalizeEmbeddingModel(input.embeddingModel);
  const dimensions = normalizeDimensions(input.dimensions);
  const queryEmbedding = normalizeEmbedding(input.embedding, dimensions);
  const limit = normalizeSearchLimit(input.limit);
  const minScore = normalizeMinScore(input.minScore);

  const distance = cosineDistance(workspacePromptEmbeddings.embedding, queryEmbedding);
  const score = sql<number>`1 - (${distance})`;
  const maxDistance = 1 - minScore;

  const conditions: SQL[] = [
    eq(workspacePromptEmbeddings.workspaceId, input.workspaceId),
    eq(workspacePromptEmbeddings.embeddingModel, embeddingModel),
    lte(distance, maxDistance)
  ];

  if (input.agentConfigId !== undefined) {
    conditions.push(buildAgentConfigCondition(input.agentConfigId));
  }

  if (input.activeOnly !== false) {
    conditions.push(eq(workspacePrompts.isActive, true));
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

  const rows = await db
    .select({
      id: workspacePromptEmbeddings.id,
      workspaceId: workspacePromptEmbeddings.workspaceId,
      agentConfigId: workspacePrompts.agentConfigId,
      promptId: workspacePromptEmbeddings.promptId,
      vectorIndexId: workspacePromptEmbeddings.vectorIndexId,
      promptKey: workspacePromptEmbeddings.promptKey,
      promptTitle: workspacePrompts.title,
      promptType: workspacePrompts.promptType,
      scope: workspacePrompts.scope,
      language: workspacePrompts.language,
      chunkIndex: workspacePromptEmbeddings.chunkIndex,
      chunkContent: workspacePromptEmbeddings.chunkContent,
      embeddingModel: workspacePromptEmbeddings.embeddingModel,
      dimensions: workspacePromptEmbeddings.dimensions,
      sourceHash: workspacePromptEmbeddings.sourceHash,
      contentHash: workspacePromptEmbeddings.contentHash,
      metadataJson: workspacePromptEmbeddings.metadataJson,
      distance,
      score,
      createdAt: workspacePromptEmbeddings.createdAt,
      updatedAt: workspacePromptEmbeddings.updatedAt
    })
    .from(workspacePromptEmbeddings)
    .innerJoin(
      workspacePrompts,
      and(
        eq(workspacePromptEmbeddings.promptId, workspacePrompts.id),
        eq(workspacePromptEmbeddings.workspaceId, workspacePrompts.workspaceId)
      )
    )
    .where(and(...conditions))
    .orderBy(desc(score), asc(workspacePromptEmbeddings.chunkIndex))
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    distance: Number(row.distance),
    score: Number(row.score)
  }));
}

export async function deleteWorkspacePromptEmbedding(input: {
  workspaceId: string;
  embeddingId: string;
}): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(workspacePromptEmbeddings)
    .where(
      and(
        eq(workspacePromptEmbeddings.workspaceId, input.workspaceId),
        eq(workspacePromptEmbeddings.id, input.embeddingId)
      )
    )
    .returning({ id: workspacePromptEmbeddings.id });

  return deleted.length > 0;
}

export async function deleteWorkspacePromptEmbeddingsByPrompt(input: {
  workspaceId: string;
  promptId: string;
  embeddingModel?: string;
}): Promise<number> {
  const db = getDb();

  const conditions: SQL[] = [
    eq(workspacePromptEmbeddings.workspaceId, input.workspaceId),
    eq(workspacePromptEmbeddings.promptId, input.promptId)
  ];

  if (input.embeddingModel) {
    conditions.push(eq(workspacePromptEmbeddings.embeddingModel, input.embeddingModel.trim()));
  }

  const deleted = await db
    .delete(workspacePromptEmbeddings)
    .where(and(...conditions))
    .returning({ id: workspacePromptEmbeddings.id });

  return deleted.length;
}

export async function deleteWorkspacePromptEmbeddingsByVectorIndex(input: {
  workspaceId: string;
  vectorIndexId: string;
}): Promise<number> {
  const db = getDb();

  const deleted = await db
    .delete(workspacePromptEmbeddings)
    .where(
      and(
        eq(workspacePromptEmbeddings.workspaceId, input.workspaceId),
        eq(workspacePromptEmbeddings.vectorIndexId, input.vectorIndexId)
      )
    )
    .returning({ id: workspacePromptEmbeddings.id });

  return deleted.length;
}

export async function deleteWorkspacePromptEmbeddingsByWorkspace(input: {
  workspaceId: string;
}): Promise<number> {
  const db = getDb();

  const deleted = await db
    .delete(workspacePromptEmbeddings)
    .where(eq(workspacePromptEmbeddings.workspaceId, input.workspaceId))
    .returning({ id: workspacePromptEmbeddings.id });

  return deleted.length;
}

export async function findWorkspacePromptEmbeddingIdsByPrompts(input: {
  workspaceId: string;
  promptIds: string[];
}): Promise<string[]> {
  const db = getDb();
  const promptIds = input.promptIds.map((id) => id.trim()).filter(Boolean);

  if (promptIds.length === 0) {
    return [];
  }

  const rows = await db
    .select({ id: workspacePromptEmbeddings.id })
    .from(workspacePromptEmbeddings)
    .where(
      and(
        eq(workspacePromptEmbeddings.workspaceId, input.workspaceId),
        inArray(workspacePromptEmbeddings.promptId, promptIds)
      )
    );

  return rows.map((row) => row.id);
}

function buildNewWorkspacePromptEmbedding(
  input: CreateWorkspacePromptEmbeddingInput
): NewWorkspacePromptEmbedding {
  const dimensions = normalizeDimensions(input.dimensions);
  const embedding = normalizeEmbedding(input.embedding, dimensions);

  return {
    workspaceId: input.workspaceId,
    promptId: input.promptId,
    vectorIndexId: normalizeNullableText(input.vectorIndexId),
    promptKey: normalizeRequiredText(input.promptKey, "promptKey"),
    chunkIndex: normalizeChunkIndex(input.chunkIndex),
    chunkContent: normalizeRequiredText(input.chunkContent, "chunkContent"),
    embeddingModel: normalizeEmbeddingModel(input.embeddingModel),
    dimensions,
    embedding,
    sourceHash: normalizeNullableText(input.sourceHash),
    contentHash: normalizeNullableText(input.contentHash),
    metadataJson: input.metadataJson
  };
}

function buildAgentConfigCondition(agentConfigId: string | null): SQL {
  if (agentConfigId === null) {
    return isNull(workspacePrompts.agentConfigId);
  }

  return eq(workspacePrompts.agentConfigId, normalizeRequiredText(agentConfigId, "agentConfigId"));
}

function normalizeEmbedding(value: number[], dimensions: number): number[] {
  if (!Array.isArray(value)) {
    throw new Error("Embedding must be an array of numbers.");
  }

  if (value.length !== dimensions) {
    throw new Error(`Embedding must have exactly ${dimensions} dimensions.`);
  }

  for (const item of value) {
    if (!Number.isFinite(item)) {
      throw new Error("Embedding must contain only finite numbers.");
    }
  }

  return value;
}

function normalizeEmbeddingModel(value: string | undefined): string {
  return value?.trim() || env.OPENAI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL;
}

function normalizeDimensions(value: number | undefined): number {
  const dimensions = value ?? env.OPENAI_EMBEDDING_DIMENSIONS ?? DEFAULT_EMBEDDING_DIMENSIONS;

  if (dimensions !== DEFAULT_EMBEDDING_DIMENSIONS) {
    throw new Error(
      `This pgvector schema expects ${DEFAULT_EMBEDDING_DIMENSIONS} embedding dimensions.`
    );
  }

  return dimensions;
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

function normalizeChunkIndex(value: number): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error("chunkIndex must be a non-negative integer.");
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

function normalizeSearchLimit(value: number | undefined): number {
  return Math.min(Math.max(value ?? env.VECTOR_SEARCH_TOP_K, 1), 20);
}

function normalizeMinScore(value: number | undefined): number {
  const score = value ?? env.VECTOR_SEARCH_MIN_SCORE;

  if (!Number.isFinite(score)) {
    return 0.62;
  }

  return Math.min(Math.max(score, 0), 1);
}