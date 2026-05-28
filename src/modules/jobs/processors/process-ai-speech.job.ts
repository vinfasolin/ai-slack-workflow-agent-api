import type { Job } from "bullmq";
import { generateSpeechAudioFile } from "../../ai/ai-audio.service";
import type { WorkflowResult } from "../../../types/workflow.types";

export type AiSpeechJobData = {
  text: string;
  instructions?: string | null;
  outputDir?: string | null;
  filenamePrefix?: string | null;
};

export async function processAiSpeechJob(job: Job<AiSpeechJobData>): Promise<WorkflowResult> {
  const text = job.data.text.trim();

  if (!text) {
    throw new Error("text is required for speech generation.");
  }

  const audio = await generateSpeechAudioFile({
    text,
    instructions: job.data.instructions,
    outputDir: job.data.outputDir,
    filenamePrefix: job.data.filenamePrefix
  });

  return {
    title: "AI Speech Generation",
    content: audio.mock
      ? `Mock speech generation completed. File saved at: ${audio.filePath}`
      : `Speech audio generated successfully. File saved at: ${audio.filePath}`,
    metadata: {
      model: audio.model,
      voice: audio.voice,
      format: audio.format,
      mimeType: audio.mimeType,
      mock: audio.mock,
      sizeBytes: audio.sizeBytes
    },
    artifacts: [
      {
        type: audio.mock ? "file" : "audio",
        label: audio.mock ? "Mock speech output" : "Generated speech audio",
        filePath: audio.filePath,
        mimeType: audio.mimeType,
        sizeBytes: audio.sizeBytes,
        metadata: {
          model: audio.model,
          voice: audio.voice,
          format: audio.format,
          mock: audio.mock
        }
      }
    ]
  };
}