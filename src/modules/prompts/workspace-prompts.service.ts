import { createHash } from "node:crypto";
import {
  createWorkspacePrompt as createWorkspacePromptRecord,
  deactivateWorkspacePrompt as deactivateWorkspacePromptRecord,
  deleteWorkspacePrompt as deleteWorkspacePromptRecord,
  findWorkspacePromptById,
  findWorkspacePromptByKey,
  listActiveWorkspacePrompts as listActiveWorkspacePromptRecords,
  listWorkspacePrompts as listWorkspacePromptRecords,
  markWorkspacePromptIndexed,
  setDefaultWorkspacePrompt as setDefaultWorkspacePromptRecord,
  updateWorkspacePrompt as updateWorkspacePromptRecord,
  upsertWorkspacePrompt as upsertWorkspacePromptRecord,
  type CreateWorkspacePromptInput,
  type ListWorkspacePromptsInput,
  type SetDefaultWorkspacePromptInput,
  type UpdateWorkspacePromptInput
} from "../../db/repositories/workspace-prompts.repository";
import {
  deleteWorkspacePromptEmbeddingsByPrompt,
  replaceWorkspacePromptEmbeddings,
  searchWorkspacePromptEmbeddings,
  type WorkspacePromptEmbeddingSearchResult
} from "../../db/repositories/workspace-prompt-embeddings.repository";
import type { WorkspacePrompt } from "../../db/schema";
import { generateEmbeddingChunks, generateTextEmbedding } from "../ai/ai-embedding.service";

export type WorkspacePromptIndexingOptions = {
  force?: boolean;
  includeInactive?: boolean;
  vectorIndexId?: string | null;
  maxChunkChars?: number;
  overlapChars?: number;
  metadataJson?: unknown;
};

export type WorkspacePromptMutationInput = CreateWorkspacePromptInput & {
  index?: boolean;
  indexing?: WorkspacePromptIndexingOptions;
};

export type WorkspacePromptUpdateInput = {
  workspaceId: string;
  promptId: string;
  data: UpdateWorkspacePromptInput;
  index?: boolean;
  indexing?: WorkspacePromptIndexingOptions;
};

export type WorkspacePromptMutationResult = {
  prompt: WorkspacePrompt;
  indexed: boolean;
  chunksIndexed: number;
  mock: boolean | null;
  contentHash: string | null;
  reason?: string;
};

export type IndexWorkspacePromptInput = WorkspacePromptIndexingOptions & {
  workspaceId: string;
  promptId: string;
};

export type SearchRelevantWorkspacePromptsInput = {
  workspaceId: string;
  agentConfigId?: string | null;
  query: string;
  promptType?: string;
  scope?: string;
  language?: string;
  activeOnly?: boolean;
  limit?: number;
  minScore?: number;
};

export type RelevantWorkspacePromptResult = WorkspacePromptEmbeddingSearchResult & {
  queryEmbeddingModel: string;
  queryEmbeddingDimensions: number;
  queryMock: boolean;
};

export type WorkspacePromptContextInput = SearchRelevantWorkspacePromptsInput & {
  maxContextChars?: number;
};

export type WorkspacePromptContextResult = {
  content: string;
  matches: RelevantWorkspacePromptResult[];
};

export async function createWorkspacePrompt(
  input: WorkspacePromptMutationInput
): Promise<WorkspacePromptMutationResult> {
  const prompt = await createWorkspacePromptRecord(input);

  if (input.index === false) {
    return buildNotIndexedResult(prompt, "Indexing skipped by caller.");
  }

  return indexPromptRecord(prompt, input.indexing);
}

export async function upsertWorkspacePrompt(
  input: WorkspacePromptMutationInput
): Promise<WorkspacePromptMutationResult> {
  const prompt = await upsertWorkspacePromptRecord(input);

  if (input.index === false) {
    return buildNotIndexedResult(prompt, "Indexing skipped by caller.");
  }

  return indexPromptRecord(prompt, {
    ...input.indexing,
    force: input.indexing?.force ?? true
  });
}

export async function updateWorkspacePrompt(
  input: WorkspacePromptUpdateInput
): Promise<WorkspacePromptMutationResult | null> {
  const prompt = await updateWorkspacePromptRecord({
    workspaceId: input.workspaceId,
    promptId: input.promptId,
    data: input.data
  });

  if (!prompt) {
    return null;
  }

  const contentChanged = typeof input.data.content === "string";

  if (input.index === false) {
    return buildNotIndexedResult(prompt, "Indexing skipped by caller.");
  }

  if (!contentChanged && input.index !== true && !input.indexing?.force) {
    return buildNotIndexedResult(prompt, "Prompt content was not changed.");
  }

  return indexPromptRecord(prompt, {
    ...input.indexing,
    force: input.indexing?.force ?? contentChanged
  });
}

export async function indexWorkspacePrompt(
  input: IndexWorkspacePromptInput
): Promise<WorkspacePromptMutationResult> {
  const prompt = await findWorkspacePromptById({
    workspaceId: input.workspaceId,
    promptId: input.promptId
  });

  if (!prompt) {
    throw new Error("Workspace prompt not found.");
  }

  return indexPromptRecord(prompt, input);
}

export async function reindexWorkspacePrompt(input: {
  workspaceId: string;
  promptId: string;
  indexing?: WorkspacePromptIndexingOptions;
}): Promise<WorkspacePromptMutationResult> {
  return indexWorkspacePrompt({
    workspaceId: input.workspaceId,
    promptId: input.promptId,
    ...input.indexing,
    force: true
  });
}

export async function removeWorkspacePromptEmbeddings(input: {
  workspaceId: string;
  promptId: string;
}): Promise<number> {
  return deleteWorkspacePromptEmbeddingsByPrompt({
    workspaceId: input.workspaceId,
    promptId: input.promptId
  });
}

export async function searchRelevantWorkspacePrompts(
  input: SearchRelevantWorkspacePromptsInput
): Promise<RelevantWorkspacePromptResult[]> {
  const query = normalizeRequiredText(input.query, "query");

  const queryEmbedding = await generateTextEmbedding({
    text: query
  });

  const matches = await searchWorkspacePromptEmbeddings({
    workspaceId: input.workspaceId,
    agentConfigId: input.agentConfigId,
    embedding: queryEmbedding.embedding,
    embeddingModel: queryEmbedding.model,
    dimensions: queryEmbedding.dimensions,
    promptType: input.promptType,
    scope: input.scope,
    language: input.language,
    activeOnly: input.activeOnly,
    limit: input.limit,
    minScore: input.minScore
  });

  return matches.map((match) => ({
    ...match,
    queryEmbeddingModel: queryEmbedding.model,
    queryEmbeddingDimensions: queryEmbedding.dimensions,
    queryMock: queryEmbedding.mock
  }));
}

export async function buildWorkspacePromptContext(
  input: WorkspacePromptContextInput
): Promise<WorkspacePromptContextResult> {
  const matches = await searchRelevantWorkspacePrompts(input);
  const maxContextChars = normalizeMaxContextChars(input.maxContextChars);

  const content = truncateContext(
    matches
      .map((match, index) =>
        [
          `# Prompt ${index + 1}: ${match.promptTitle}`,
          `Key: ${match.promptKey}`,
          `Agent Config: ${match.agentConfigId ?? "global"}`,
          `Type: ${match.promptType}`,
          `Scope: ${match.scope}`,
          `Language: ${match.language}`,
          `Score: ${match.score.toFixed(4)}`,
          "",
          match.chunkContent
        ].join("\n")
      )
      .join("\n\n---\n\n"),
    maxContextChars
  );

  return {
    content,
    matches
  };
}

export async function getWorkspacePromptById(input: {
  workspaceId: string;
  promptId: string;
}): Promise<WorkspacePrompt | null> {
  return findWorkspacePromptById(input);
}

export async function getWorkspacePromptByKey(input: {
  workspaceId: string;
  key: string;
}): Promise<WorkspacePrompt | null> {
  return findWorkspacePromptByKey(input);
}

export async function listWorkspacePrompts(
  input: ListWorkspacePromptsInput
): Promise<WorkspacePrompt[]> {
  return listWorkspacePromptRecords(input);
}

export async function listActiveWorkspacePrompts(input: {
  workspaceId: string;
  agentConfigId?: string | null;
  promptType?: string;
  scope?: string;
  language?: string;
  limit?: number;
}): Promise<WorkspacePrompt[]> {
  return listActiveWorkspacePromptRecords(input);
}

export async function setDefaultWorkspacePrompt(
  input: SetDefaultWorkspacePromptInput
): Promise<WorkspacePrompt | null> {
  return setDefaultWorkspacePromptRecord(input);
}

export async function deactivateWorkspacePrompt(input: {
  workspaceId: string;
  promptId: string;
}): Promise<WorkspacePrompt | null> {
  return deactivateWorkspacePromptRecord(input);
}

export async function deleteWorkspacePrompt(input: {
  workspaceId: string;
  promptId: string;
}): Promise<boolean> {
  return deleteWorkspacePromptRecord(input);
}

async function indexPromptRecord(
  prompt: WorkspacePrompt,
  options?: WorkspacePromptIndexingOptions
): Promise<WorkspacePromptMutationResult> {
  if (!prompt.isActive && !options?.includeInactive) {
    return buildNotIndexedResult(prompt, "Prompt is inactive.");
  }

  const contentHash = hashPromptContent(prompt.content);

  if (!options?.force && prompt.lastIndexedAt && prompt.contentHash === contentHash) {
    return {
      prompt,
      indexed: false,
      chunksIndexed: 0,
      mock: null,
      contentHash,
      reason: "Prompt is already indexed with the current content hash."
    };
  }

  const chunks = await generateEmbeddingChunks({
    text: prompt.content,
    maxChunkChars: options?.maxChunkChars,
    overlapChars: options?.overlapChars
  });

  const firstChunk = chunks[0];

  if (!firstChunk) {
    throw new Error("No embedding chunks were generated for the prompt.");
  }

  const embeddings = await replaceWorkspacePromptEmbeddings({
    workspaceId: prompt.workspaceId,
    promptId: prompt.id,
    promptKey: prompt.key,
    vectorIndexId: options?.vectorIndexId,
    embeddingModel: firstChunk.model,
    dimensions: firstChunk.dimensions,
    chunks: chunks.map((chunk) => ({
      chunkIndex: chunk.chunkIndex,
      chunkContent: chunk.content,
      embedding: chunk.embedding,
      sourceHash: contentHash,
      contentHash,
      metadataJson: mergeMetadata(
        {
          source: "workspace_prompt",
          workspaceId: prompt.workspaceId,
          agentConfigId: prompt.agentConfigId,
          promptId: prompt.id,
          promptKey: prompt.key,
          promptType: prompt.promptType,
          scope: prompt.scope,
          language: prompt.language,
          title: prompt.title,
          embeddingModel: chunk.model,
          dimensions: chunk.dimensions,
          mock: chunk.mock
        },
        options?.metadataJson
      )
    }))
  });

  const updatedPrompt = await markWorkspacePromptIndexed({
    workspaceId: prompt.workspaceId,
    promptId: prompt.id,
    contentHash
  });

  return {
    prompt: updatedPrompt ?? prompt,
    indexed: true,
    chunksIndexed: embeddings.length,
    mock: firstChunk.mock,
    contentHash
  };
}

function buildNotIndexedResult(
  prompt: WorkspacePrompt,
  reason: string
): WorkspacePromptMutationResult {
  return {
    prompt,
    indexed: false,
    chunksIndexed: 0,
    mock: null,
    contentHash: prompt.contentHash,
    reason
  };
}

function hashPromptContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

function normalizeRequiredText(value: string, fieldName: string): string {
  const trimmed = value.trim();

  if (!trimmed) {
    throw new Error(`${fieldName} is required.`);
  }

  return trimmed;
}

function normalizeMaxContextChars(value: number | undefined): number {
  if (!value) {
    return 12000;
  }

  return Math.min(Math.max(value, 1000), 50000);
}

function truncateContext(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value;
  }

  return value.slice(0, maxChars).trim();
}

function mergeMetadata(base: Record<string, unknown>, extra: unknown): Record<string, unknown> {
  if (extra && typeof extra === "object" && !Array.isArray(extra)) {
    return {
      ...base,
      ...(extra as Record<string, unknown>)
    };
  }

  return base;
}