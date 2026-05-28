import OpenAI from "openai";
import { openaiConfig } from "../../config/openai";
import type { AiEmbeddingResult, AiEmbeddingsResult, AiTextResult } from "../../types/ai.types";

export class OpenAiService {
  private readonly client: OpenAI | null;

  constructor() {
    this.client = openaiConfig.apiKey ? new OpenAI({ apiKey: openaiConfig.apiKey }) : null;
  }

  async generateText(input: {
    instructions: string;
    prompt: string;
    model?: string;
    maxOutputTokens?: number;
  }): Promise<AiTextResult> {
    const model = input.model?.trim() || openaiConfig.textModel;
    const instructions = input.instructions.trim();
    const prompt = input.prompt.trim();

    if (openaiConfig.mockMode) {
      return {
        model,
        mock: true,
        content: this.createMockText(prompt)
      };
    }

    if (!this.client) {
      throw new Error("OPENAI_API_KEY is not configured and OPENAI_MOCK_MODE is disabled.");
    }

    const response = await this.client.responses.create({
      model,
      instructions,
      input: prompt,
      max_output_tokens: input.maxOutputTokens ?? 1200
    });

    const content = response.output_text?.trim();

    if (!content) {
      throw new Error("OpenAI returned an empty response.");
    }

    return {
      model,
      mock: false,
      content
    };
  }

  async generateEmbedding(input: {
    text: string;
    model?: string;
    dimensions?: number;
  }): Promise<AiEmbeddingResult> {
    const text = input.text.trim();
    const model = input.model?.trim() || openaiConfig.embeddingModel;
    const dimensions = input.dimensions ?? openaiConfig.embeddingDimensions;

    if (!text) {
      throw new Error("Text is required to generate an embedding.");
    }

    if (openaiConfig.mockMode) {
      return {
        model,
        dimensions,
        mock: true,
        embedding: this.createMockEmbedding(text, dimensions)
      };
    }

    if (!this.client) {
      throw new Error("OPENAI_API_KEY is not configured and OPENAI_MOCK_MODE is disabled.");
    }

    const response = await this.client.embeddings.create({
      model,
      input: text,
      dimensions,
      encoding_format: "float"
    });

    const embedding = response.data[0]?.embedding;

    if (!embedding || embedding.length === 0) {
      throw new Error("OpenAI returned an empty embedding response.");
    }

    if (embedding.length !== dimensions) {
      throw new Error(
        `OpenAI returned an embedding with ${embedding.length} dimensions, but ${dimensions} were expected.`
      );
    }

    return {
      model,
      dimensions,
      mock: false,
      embedding
    };
  }

  async generateEmbeddings(input: {
    texts: string[];
    model?: string;
    dimensions?: number;
  }): Promise<AiEmbeddingsResult> {
    const texts = input.texts.map((text) => text.trim()).filter(Boolean);
    const model = input.model?.trim() || openaiConfig.embeddingModel;
    const dimensions = input.dimensions ?? openaiConfig.embeddingDimensions;

    if (texts.length === 0) {
      throw new Error("At least one text is required to generate embeddings.");
    }

    if (openaiConfig.mockMode) {
      return {
        model,
        dimensions,
        mock: true,
        embeddings: texts.map((text) => this.createMockEmbedding(text, dimensions))
      };
    }

    if (!this.client) {
      throw new Error("OPENAI_API_KEY is not configured and OPENAI_MOCK_MODE is disabled.");
    }

    const response = await this.client.embeddings.create({
      model,
      input: texts,
      dimensions,
      encoding_format: "float"
    });

    const embeddings = response.data.map((item) => item.embedding);

    if (embeddings.length !== texts.length) {
      throw new Error(
        `OpenAI returned ${embeddings.length} embeddings, but ${texts.length} were expected.`
      );
    }

    for (const embedding of embeddings) {
      if (!embedding || embedding.length === 0) {
        throw new Error("OpenAI returned an empty embedding response.");
      }

      if (embedding.length !== dimensions) {
        throw new Error(
          `OpenAI returned an embedding with ${embedding.length} dimensions, but ${dimensions} were expected.`
        );
      }
    }

    return {
      model,
      dimensions,
      mock: false,
      embeddings
    };
  }

  private createMockText(prompt: string): string {
    return [
      "[MOCK AI RESPONSE]",
      "This is a local development response because OPENAI_MOCK_MODE is enabled.",
      "",
      "Input summary:",
      prompt.slice(0, 600) || "No input provided.",
      "",
      "Next steps:",
      "- Configure OPENAI_API_KEY.",
      "- Set OPENAI_MOCK_MODE=false.",
      "- Run the worker again."
    ].join("\n");
  }

  private createMockEmbedding(text: string, dimensions: number): number[] {
    const seed = this.createSeed(text);
    const embedding: number[] = [];

    let state = seed;

    for (let index = 0; index < dimensions; index += 1) {
      state = (state * 1664525 + 1013904223) >>> 0;

      const value = state / 0xffffffff;
      embedding.push(Number((value * 2 - 1).toFixed(8)));
    }

    return this.normalizeVector(embedding);
  }

  private createSeed(text: string): number {
    let hash = 2166136261;

    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }

    return hash >>> 0;
  }

  private normalizeVector(vector: number[]): number[] {
    const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));

    if (magnitude === 0) {
      return vector;
    }

    return vector.map((value) => Number((value / magnitude).toFixed(8)));
  }
}

export const openAiService = new OpenAiService();