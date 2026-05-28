import type { Job } from "bullmq";
import { transcribeAudioFile } from "../../ai/ai-audio.service";
import type { WorkflowResult } from "../../../types/workflow.types";

export type AiAudioTranscriptionJobData = {
  filePath: string;
  language?: string | null;
};

export async function processAiAudioTranscriptionJob(
  job: Job<AiAudioTranscriptionJobData>
): Promise<WorkflowResult> {
  const filePath = job.data.filePath.trim();
  const language = job.data.language?.trim() || undefined;

  if (!filePath) {
    throw new Error("filePath is required for audio transcription.");
  }

  const transcription = await transcribeAudioFile({
    filePath,
    language
  });

  const content = transcription.text.trim() || "No transcription text was returned.";

  return {
    title: "AI Audio Transcription",
    content,
    metadata: {
      model: transcription.model,
      mock: transcription.mock,
      language: language ?? null,
      sourceFilePath: filePath
    },
    artifacts: [
      {
        type: "transcription",
        label: "Audio transcription",
        filePath,
        mimeType: "text/plain",
        metadata: {
          model: transcription.model,
          mock: transcription.mock,
          language: language ?? null,
          sourceFilePath: filePath
        }
      }
    ]
  };
}