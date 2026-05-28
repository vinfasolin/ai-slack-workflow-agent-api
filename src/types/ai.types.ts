export type AiTextResult = {
  content: string;
  model: string;
  mock: boolean;
};

export type AiEmbeddingResult = {
  embedding: number[];
  model: string;
  dimensions: number;
  mock: boolean;
};

export type AiEmbeddingsResult = {
  embeddings: number[][];
  model: string;
  dimensions: number;
  mock: boolean;
};

export type AiWorkflowKind =
  | "brief"
  | "summary"
  | "tasks"
  | "image"
  | "image-analysis"
  | "audio-transcription"
  | "speech";