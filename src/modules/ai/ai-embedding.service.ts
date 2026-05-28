import { env } from "../../config/env";
import { openaiConfig } from "../../config/openai";
import { truncateText } from "../../shared/utils/text.util";
import { openAiService } from "./openai.service";
import type { AiEmbeddingResult, AiEmbeddingsResult } from "../../types/ai.types";

const DEFAULT_MAX_CHUNK_CHARS = 3000;
const DEFAULT_CHUNK_OVERLAP_CHARS = 300;

export type GenerateTextEmbeddingInput = {
  text: string;
  model?: string;
  dimensions?: number;
};

export type GenerateTextEmbeddingsInput = {
  texts: string[];
  model?: string;
  dimensions?: number;
};

export type EmbeddingTextChunk = {
  chunkIndex: number;
  content: string;
};

export type GenerateEmbeddingChunksInput = {
  text: string;
  model?: string;
  dimensions?: number;
  maxChunkChars?: number;
  overlapChars?: number;
};

export type GeneratedEmbeddingChunk = {
  chunkIndex: number;
  content: string;
  embedding: number[];
  model: string;
  dimensions: number;
  mock: boolean;
};

export async function generateTextEmbedding(
  input: GenerateTextEmbeddingInput
): Promise<AiEmbeddingResult> {
  if (!env.AI_ALLOW_SEMANTIC_PROMPT_SEARCH) {
    throw new Error("Semantic prompt search is disabled.");
  }

  const text = normalizeEmbeddingText(input.text);
  const model = normalizeEmbeddingModel(input.model);
  const dimensions = normalizeEmbeddingDimensions(input.dimensions);

  return openAiService.generateEmbedding({
    text,
    model,
    dimensions
  });
}

export async function generateTextEmbeddings(
  input: GenerateTextEmbeddingsInput
): Promise<AiEmbeddingsResult> {
  if (!env.AI_ALLOW_SEMANTIC_PROMPT_SEARCH) {
    throw new Error("Semantic prompt search is disabled.");
  }

  const texts = input.texts.map(normalizeEmbeddingText).filter(Boolean);

  if (texts.length === 0) {
    throw new Error("At least one text is required to generate embeddings.");
  }

  const model = normalizeEmbeddingModel(input.model);
  const dimensions = normalizeEmbeddingDimensions(input.dimensions);

  return openAiService.generateEmbeddings({
    texts,
    model,
    dimensions
  });
}

export async function generateEmbeddingChunks(
  input: GenerateEmbeddingChunksInput
): Promise<GeneratedEmbeddingChunk[]> {
  if (!env.AI_ALLOW_SEMANTIC_PROMPT_SEARCH) {
    throw new Error("Semantic prompt search is disabled.");
  }

  const chunks = splitTextIntoEmbeddingChunks({
    text: input.text,
    maxChunkChars: input.maxChunkChars,
    overlapChars: input.overlapChars
  });

  if (chunks.length === 0) {
    throw new Error("At least one text chunk is required to generate embeddings.");
  }

  const model = normalizeEmbeddingModel(input.model);
  const dimensions = normalizeEmbeddingDimensions(input.dimensions);

  const result = await openAiService.generateEmbeddings({
    texts: chunks.map((chunk) => chunk.content),
    model,
    dimensions
  });

  return chunks.map((chunk, index) => ({
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
    embedding: result.embeddings[index] ?? [],
    model: result.model,
    dimensions: result.dimensions,
    mock: result.mock
  }));
}

export function splitTextIntoEmbeddingChunks(input: {
  text: string;
  maxChunkChars?: number;
  overlapChars?: number;
}): EmbeddingTextChunk[] {
  const text = normalizeEmbeddingText(input.text);
  const maxChunkChars = normalizeMaxChunkChars(input.maxChunkChars);
  const overlapChars = normalizeOverlapChars(input.overlapChars, maxChunkChars);

  if (text.length <= maxChunkChars) {
    return [
      {
        chunkIndex: 0,
        content: text
      }
    ];
  }

  const chunks: EmbeddingTextChunk[] = [];
  let start = 0;

  while (start < text.length) {
    const rawEnd = Math.min(start + maxChunkChars, text.length);
    const end = findSafeChunkEnd(text, start, rawEnd, maxChunkChars);

    const content = text.slice(start, end).trim();

    if (content) {
      chunks.push({
        chunkIndex: chunks.length,
        content
      });
    }

    if (end >= text.length) {
      break;
    }

    start = Math.max(end - overlapChars, start + 1);
  }

  return chunks;
}

function normalizeEmbeddingText(value: string): string {
  const text = truncateText(value.replace(/\s+/g, " ").trim(), env.AI_MAX_CONTEXT_CHARS);

  if (!text) {
    throw new Error("Text is required to generate embeddings.");
  }

  return text;
}

function normalizeEmbeddingModel(value?: string): string {
  return value?.trim() || openaiConfig.embeddingModel;
}

function normalizeEmbeddingDimensions(value?: number): number {
  const dimensions = value ?? openaiConfig.embeddingDimensions;

  if (!Number.isInteger(dimensions) || dimensions <= 0) {
    throw new Error("Embedding dimensions must be a positive integer.");
  }

  if (dimensions !== 1536) {
    throw new Error("The current pgvector schema expects embeddings with 1536 dimensions.");
  }

  return dimensions;
}

function normalizeMaxChunkChars(value?: number): number {
  if (value === undefined) {
    return Math.min(DEFAULT_MAX_CHUNK_CHARS, env.AI_MAX_CONTEXT_CHARS);
  }

  if (!Number.isInteger(value) || value <= 0) {
    throw new Error("maxChunkChars must be a positive integer.");
  }

  return Math.min(value, env.AI_MAX_CONTEXT_CHARS);
}

function normalizeOverlapChars(value: number | undefined, maxChunkChars: number): number {
  const overlap = value ?? DEFAULT_CHUNK_OVERLAP_CHARS;

  if (!Number.isInteger(overlap) || overlap < 0) {
    throw new Error("overlapChars must be a non-negative integer.");
  }

  if (overlap >= maxChunkChars) {
    throw new Error("overlapChars must be smaller than maxChunkChars.");
  }

  return overlap;
}

function findSafeChunkEnd(text: string, start: number, rawEnd: number, maxChunkChars: number): number {
  if (rawEnd >= text.length) {
    return text.length;
  }

  const minEnd = start + Math.floor(maxChunkChars * 0.65);
  const candidates = [
    text.lastIndexOf("\n\n", rawEnd),
    text.lastIndexOf("\n", rawEnd),
    text.lastIndexOf(". ", rawEnd),
    text.lastIndexOf("; ", rawEnd),
    text.lastIndexOf(", ", rawEnd),
    text.lastIndexOf(" ", rawEnd)
  ];

  const bestCandidate = candidates.find((candidate) => candidate > minEnd);

  if (!bestCandidate) {
    return rawEnd;
  }

  return bestCandidate + 1;
}