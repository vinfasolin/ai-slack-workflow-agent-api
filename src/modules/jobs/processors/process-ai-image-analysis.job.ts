import type { Job } from "bullmq";
import { generateImageAnalysisWorkflow } from "../../workflows/image-analysis.workflow";

export type AiImageAnalysisJobData = {
  imageUrl: string;
  question?: string | null;
};

export async function processAiImageAnalysisJob(job: Job<AiImageAnalysisJobData>) {
  const imageUrl = job.data.imageUrl.trim();
  const question = job.data.question?.trim() || undefined;

  if (!imageUrl) {
    throw new Error("imageUrl is required for image analysis.");
  }

  return generateImageAnalysisWorkflow({
    imageUrl,
    question
  });
}