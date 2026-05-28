export type SlackCommandJobData = {
  teamId: string;
  channelId: string;
  userId: string;
  command: string;
  text: string;
  responseUrl?: string;
  triggerId?: string;
};

export type SlackEventJobData = {
  teamId?: string;
  eventId?: string;
  eventType: string;
  payload: unknown;
};

export type AiWorkflowResponseTarget = {
  responseUrl?: string;
  channelId?: string;
  threadTs?: string;
};

export type AiTextWorkflowJobData = AiWorkflowResponseTarget & {
  type: "brief" | "summary" | "tasks";
  prompt: string;
};

export type AiImageGenerationJobData = AiWorkflowResponseTarget & {
  type: "image";
  prompt: string;
};

export type AiImageAnalysisWorkflowJobData = AiWorkflowResponseTarget & {
  type: "image-analysis";
  imageUrl: string;
  question?: string | null;
};

export type AiAudioTranscriptionWorkflowJobData = AiWorkflowResponseTarget & {
  type: "audio-transcription";
  filePath: string;
  language?: string | null;
};

export type AiSpeechWorkflowJobData = AiWorkflowResponseTarget & {
  type: "speech";
  text: string;
  instructions?: string | null;
  outputDir?: string | null;
  filenamePrefix?: string | null;
};

export type AiWorkflowJobData =
  | AiTextWorkflowJobData
  | AiImageGenerationJobData
  | AiImageAnalysisWorkflowJobData
  | AiAudioTranscriptionWorkflowJobData
  | AiSpeechWorkflowJobData;