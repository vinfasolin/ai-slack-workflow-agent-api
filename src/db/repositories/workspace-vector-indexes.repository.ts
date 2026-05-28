import { and, asc, desc, eq, type SQL } from "drizzle-orm";
import { env } from "../../config/env";
import { getDb } from "../client";
import {
  workspaceVectorIndexes,
  type NewWorkspaceVectorIndex,
  type WorkspaceVectorIndex
} from "../schema";

const DEFAULT_SOURCE_TYPE = "prompts";
const DEFAULT_SCOPE = "slack";
const DEFAULT_STORAGE_MODE = "pgvector";
const DEFAULT_INDEX_VERSION = "v1-pgvector-prompts";
const DEFAULT_EMBEDDING_MODEL = "text-embedding-3-small";
const DEFAULT_EMBEDDING_DIMENSIONS = 1536;

export type WorkspaceVectorIndexStatus = "pending" | "building" | "ready" | "failed";

export type WorkspaceVectorIndexData = {
  sourceType?: string;
  scope?: string;
  storageMode?: string;
  embeddingModel?: string;
  dimensions?: number;
  indexVersion?: string;
  indexFilePath?: string | null;
  metadataFilePath?: string | null;
  totalDocuments?: number;
  totalChunks?: number;
  checksum?: string | null;
  status?: WorkspaceVectorIndexStatus | string;
  errorMessage?: string | null;
  lastBuiltAt?: Date | null;
  metadataJson?: unknown | null;
};

export type CreateWorkspaceVectorIndexInput = WorkspaceVectorIndexData & {
  workspaceId: string;
};

export type UpdateWorkspaceVectorIndexInput = WorkspaceVectorIndexData;

export type ListWorkspaceVectorIndexesInput = {
  workspaceId: string;
  sourceType?: string;
  scope?: string;
  storageMode?: string;
  status?: WorkspaceVectorIndexStatus | string;
  limit?: number;
  offset?: number;
};

export async function findWorkspaceVectorIndexById(input: {
  workspaceId: string;
  vectorIndexId: string;
}): Promise<WorkspaceVectorIndex | null> {
  const db = getDb();

  const [vectorIndex] = await db
    .select()
    .from(workspaceVectorIndexes)
    .where(
      and(
        eq(workspaceVectorIndexes.workspaceId, input.workspaceId),
        eq(workspaceVectorIndexes.id, input.vectorIndexId)
      )
    )
    .limit(1);

  return vectorIndex ?? null;
}

export async function findWorkspaceVectorIndexBySourceScope(input: {
  workspaceId: string;
  sourceType?: string;
  scope?: string;
}): Promise<WorkspaceVectorIndex | null> {
  const db = getDb();

  const sourceType = normalizeOptionalText(input.sourceType) ?? DEFAULT_SOURCE_TYPE;
  const scope = normalizeOptionalText(input.scope) ?? DEFAULT_SCOPE;

  const [vectorIndex] = await db
    .select()
    .from(workspaceVectorIndexes)
    .where(
      and(
        eq(workspaceVectorIndexes.workspaceId, input.workspaceId),
        eq(workspaceVectorIndexes.sourceType, sourceType),
        eq(workspaceVectorIndexes.scope, scope)
      )
    )
    .limit(1);

  return vectorIndex ?? null;
}

export async function listWorkspaceVectorIndexes(
  input: ListWorkspaceVectorIndexesInput
): Promise<WorkspaceVectorIndex[]> {
  const db = getDb();

  const conditions: SQL[] = [eq(workspaceVectorIndexes.workspaceId, input.workspaceId)];

  if (input.sourceType) {
    conditions.push(eq(workspaceVectorIndexes.sourceType, input.sourceType.trim()));
  }

  if (input.scope) {
    conditions.push(eq(workspaceVectorIndexes.scope, input.scope.trim()));
  }

  if (input.storageMode) {
    conditions.push(eq(workspaceVectorIndexes.storageMode, input.storageMode.trim()));
  }

  if (input.status) {
    conditions.push(eq(workspaceVectorIndexes.status, input.status.trim()));
  }

  return db
    .select()
    .from(workspaceVectorIndexes)
    .where(and(...conditions))
    .orderBy(
      asc(workspaceVectorIndexes.sourceType),
      asc(workspaceVectorIndexes.scope),
      desc(workspaceVectorIndexes.updatedAt)
    )
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));
}

export async function createWorkspaceVectorIndex(
  input: CreateWorkspaceVectorIndexInput
): Promise<WorkspaceVectorIndex> {
  const db = getDb();
  const values = buildNewWorkspaceVectorIndex(input);

  const [vectorIndex] = await db.insert(workspaceVectorIndexes).values(values).returning();

  if (!vectorIndex) {
    throw new Error("Failed to create workspace vector index.");
  }

  return vectorIndex;
}

export async function upsertWorkspaceVectorIndex(
  input: CreateWorkspaceVectorIndexInput
): Promise<WorkspaceVectorIndex> {
  const db = getDb();
  const values = buildNewWorkspaceVectorIndex(input);
  const now = new Date();

  const [vectorIndex] = await db
    .insert(workspaceVectorIndexes)
    .values(values)
    .onConflictDoUpdate({
      target: [
        workspaceVectorIndexes.workspaceId,
        workspaceVectorIndexes.sourceType,
        workspaceVectorIndexes.scope
      ],
      set: {
        storageMode: values.storageMode,
        embeddingModel: values.embeddingModel,
        dimensions: values.dimensions,
        indexVersion: values.indexVersion,
        indexFilePath: values.indexFilePath,
        metadataFilePath: values.metadataFilePath,
        totalDocuments: values.totalDocuments,
        totalChunks: values.totalChunks,
        checksum: values.checksum,
        status: values.status,
        errorMessage: values.errorMessage,
        lastBuiltAt: values.lastBuiltAt,
        metadataJson: values.metadataJson,
        updatedAt: now
      }
    })
    .returning();

  if (!vectorIndex) {
    throw new Error("Failed to upsert workspace vector index.");
  }

  return vectorIndex;
}

export async function ensureWorkspaceVectorIndex(input: {
  workspaceId: string;
  defaults?: WorkspaceVectorIndexData;
}): Promise<WorkspaceVectorIndex> {
  const sourceType = input.defaults?.sourceType ?? DEFAULT_SOURCE_TYPE;
  const scope = input.defaults?.scope ?? DEFAULT_SCOPE;

  const existingIndex = await findWorkspaceVectorIndexBySourceScope({
    workspaceId: input.workspaceId,
    sourceType,
    scope
  });

  if (existingIndex) {
    return existingIndex;
  }

  return createWorkspaceVectorIndex({
    workspaceId: input.workspaceId,
    ...input.defaults,
    sourceType,
    scope
  });
}

export async function updateWorkspaceVectorIndex(input: {
  workspaceId: string;
  vectorIndexId: string;
  data: UpdateWorkspaceVectorIndexInput;
}): Promise<WorkspaceVectorIndex | null> {
  const db = getDb();
  const values = buildWorkspaceVectorIndexPatch(input.data);

  if (Object.keys(values).length === 0) {
    return findWorkspaceVectorIndexById({
      workspaceId: input.workspaceId,
      vectorIndexId: input.vectorIndexId
    });
  }

  values.updatedAt = new Date();

  const [vectorIndex] = await db
    .update(workspaceVectorIndexes)
    .set(values)
    .where(
      and(
        eq(workspaceVectorIndexes.workspaceId, input.workspaceId),
        eq(workspaceVectorIndexes.id, input.vectorIndexId)
      )
    )
    .returning();

  return vectorIndex ?? null;
}

export async function markWorkspaceVectorIndexPending(input: {
  workspaceId: string;
  vectorIndexId: string;
  metadataJson?: unknown | null;
}): Promise<WorkspaceVectorIndex | null> {
  return updateWorkspaceVectorIndex({
    workspaceId: input.workspaceId,
    vectorIndexId: input.vectorIndexId,
    data: {
      status: "pending",
      errorMessage: null,
      metadataJson: input.metadataJson
    }
  });
}

export async function markWorkspaceVectorIndexBuilding(input: {
  workspaceId: string;
  vectorIndexId: string;
  metadataJson?: unknown | null;
}): Promise<WorkspaceVectorIndex | null> {
  return updateWorkspaceVectorIndex({
    workspaceId: input.workspaceId,
    vectorIndexId: input.vectorIndexId,
    data: {
      status: "building",
      errorMessage: null,
      metadataJson: input.metadataJson
    }
  });
}

export async function markWorkspaceVectorIndexReady(input: {
  workspaceId: string;
  vectorIndexId: string;
  totalDocuments: number;
  totalChunks: number;
  checksum?: string | null;
  indexFilePath?: string | null;
  metadataFilePath?: string | null;
  metadataJson?: unknown | null;
  lastBuiltAt?: Date;
}): Promise<WorkspaceVectorIndex | null> {
  return updateWorkspaceVectorIndex({
    workspaceId: input.workspaceId,
    vectorIndexId: input.vectorIndexId,
    data: {
      status: "ready",
      errorMessage: null,
      totalDocuments: normalizeNonNegativeInteger(input.totalDocuments, "totalDocuments"),
      totalChunks: normalizeNonNegativeInteger(input.totalChunks, "totalChunks"),
      checksum: input.checksum,
      indexFilePath: input.indexFilePath,
      metadataFilePath: input.metadataFilePath,
      lastBuiltAt: input.lastBuiltAt ?? new Date(),
      metadataJson: input.metadataJson
    }
  });
}

export async function markWorkspaceVectorIndexFailed(input: {
  workspaceId: string;
  vectorIndexId: string;
  errorMessage: string;
  metadataJson?: unknown | null;
}): Promise<WorkspaceVectorIndex | null> {
  return updateWorkspaceVectorIndex({
    workspaceId: input.workspaceId,
    vectorIndexId: input.vectorIndexId,
    data: {
      status: "failed",
      errorMessage: normalizeRequiredText(input.errorMessage, "errorMessage"),
      metadataJson: input.metadataJson
    }
  });
}

export async function deleteWorkspaceVectorIndex(input: {
  workspaceId: string;
  vectorIndexId: string;
}): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(workspaceVectorIndexes)
    .where(
      and(
        eq(workspaceVectorIndexes.workspaceId, input.workspaceId),
        eq(workspaceVectorIndexes.id, input.vectorIndexId)
      )
    )
    .returning({ id: workspaceVectorIndexes.id });

  return deleted.length > 0;
}

export async function deleteWorkspaceVectorIndexesByWorkspace(input: {
  workspaceId: string;
}): Promise<number> {
  const db = getDb();

  const deleted = await db
    .delete(workspaceVectorIndexes)
    .where(eq(workspaceVectorIndexes.workspaceId, input.workspaceId))
    .returning({ id: workspaceVectorIndexes.id });

  return deleted.length;
}

function buildNewWorkspaceVectorIndex(
  input: CreateWorkspaceVectorIndexInput
): NewWorkspaceVectorIndex {
  return {
    workspaceId: input.workspaceId,
    sourceType: normalizeOptionalText(input.sourceType) ?? DEFAULT_SOURCE_TYPE,
    scope: normalizeOptionalText(input.scope) ?? DEFAULT_SCOPE,
    storageMode: normalizeStorageMode(input.storageMode),
    embeddingModel: normalizeOptionalText(input.embeddingModel) ?? env.OPENAI_EMBEDDING_MODEL,
    dimensions: normalizeEmbeddingDimensions(input.dimensions),
    indexVersion: normalizeOptionalText(input.indexVersion) ?? env.VECTOR_INDEX_VERSION,
    indexFilePath: normalizeNullableText(input.indexFilePath),
    metadataFilePath: normalizeNullableText(input.metadataFilePath),
    totalDocuments: normalizeNonNegativeInteger(input.totalDocuments ?? 0, "totalDocuments"),
    totalChunks: normalizeNonNegativeInteger(input.totalChunks ?? 0, "totalChunks"),
    checksum: normalizeNullableText(input.checksum),
    status: normalizeStatus(input.status ?? "pending"),
    errorMessage: normalizeNullableText(input.errorMessage),
    lastBuiltAt: input.lastBuiltAt ?? null,
    metadataJson: input.metadataJson ?? null
  };
}

function buildWorkspaceVectorIndexPatch(
  input: UpdateWorkspaceVectorIndexInput
): Partial<NewWorkspaceVectorIndex> {
  const values: Partial<NewWorkspaceVectorIndex> = {};

  if (input.sourceType !== undefined) {
    values.sourceType = normalizeRequiredText(input.sourceType, "sourceType");
  }

  if (input.scope !== undefined) {
    values.scope = normalizeRequiredText(input.scope, "scope");
  }

  if (input.storageMode !== undefined) {
    values.storageMode = normalizeStorageMode(input.storageMode);
  }

  if (input.embeddingModel !== undefined) {
    values.embeddingModel = normalizeRequiredText(input.embeddingModel, "embeddingModel");
  }

  if (input.dimensions !== undefined) {
    values.dimensions = normalizeEmbeddingDimensions(input.dimensions);
  }

  if (input.indexVersion !== undefined) {
    values.indexVersion = normalizeRequiredText(input.indexVersion, "indexVersion");
  }

  if (input.indexFilePath !== undefined) {
    values.indexFilePath = normalizeNullableText(input.indexFilePath);
  }

  if (input.metadataFilePath !== undefined) {
    values.metadataFilePath = normalizeNullableText(input.metadataFilePath);
  }

  if (input.totalDocuments !== undefined) {
    values.totalDocuments = normalizeNonNegativeInteger(input.totalDocuments, "totalDocuments");
  }

  if (input.totalChunks !== undefined) {
    values.totalChunks = normalizeNonNegativeInteger(input.totalChunks, "totalChunks");
  }

  if (input.checksum !== undefined) {
    values.checksum = normalizeNullableText(input.checksum);
  }

  if (input.status !== undefined) {
    values.status = normalizeStatus(input.status);
  }

  if (input.errorMessage !== undefined) {
    values.errorMessage = normalizeNullableText(input.errorMessage);
  }

  if (input.lastBuiltAt !== undefined) {
    values.lastBuiltAt = input.lastBuiltAt;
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

function normalizeStorageMode(value: string | undefined): string {
  const storageMode = normalizeOptionalText(value) ?? env.VECTOR_INDEX_STORAGE_MODE ?? DEFAULT_STORAGE_MODE;

  if (!["pgvector", "jsonl", "hybrid"].includes(storageMode)) {
    throw new Error("storageMode must be one of: pgvector, jsonl, hybrid.");
  }

  return storageMode;
}

function normalizeEmbeddingDimensions(value: number | undefined): number {
  const dimensions = value ?? env.OPENAI_EMBEDDING_DIMENSIONS ?? DEFAULT_EMBEDDING_DIMENSIONS;

  if (!Number.isInteger(dimensions) || dimensions <= 0) {
    throw new Error("dimensions must be a positive integer.");
  }

  if (dimensions !== DEFAULT_EMBEDDING_DIMENSIONS) {
    throw new Error(`The current pgvector schema expects ${DEFAULT_EMBEDDING_DIMENSIONS} dimensions.`);
  }

  return dimensions;
}

function normalizeStatus(value: string): WorkspaceVectorIndexStatus {
  const status = normalizeRequiredText(value, "status");

  if (!["pending", "building", "ready", "failed"].includes(status)) {
    throw new Error("status must be one of: pending, building, ready, failed.");
  }

  return status as WorkspaceVectorIndexStatus;
}

function normalizeNonNegativeInteger(value: number, fieldName: string): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${fieldName} must be a non-negative integer.`);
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