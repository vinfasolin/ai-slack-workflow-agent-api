export type WorkflowArtifactType =
  | "text"
  | "image"
  | "audio"
  | "transcription"
  | "file";

export type WorkflowArtifact = {
  type: WorkflowArtifactType;
  label?: string;
  filePath?: string;
  url?: string;
  mimeType?: string;
  sizeBytes?: number;
  metadata?: Record<string, unknown>;
};

export type WorkflowResult = {
  title: string;
  content: string;
  metadata?: Record<string, unknown>;
  artifacts?: WorkflowArtifact[];
};