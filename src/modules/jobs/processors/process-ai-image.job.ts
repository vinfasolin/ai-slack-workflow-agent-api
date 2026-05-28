import type { Job } from "bullmq";
import { generateImage } from "../../ai/ai-image.service";
import type { AiImageGenerationJobData } from "../../../types/jobs.types";

export async function processAiImageJob(job: Job<AiImageGenerationJobData>) {
  const prompt = job.data.prompt.trim() || "Generate a professional image based on the provided request.";

  return generateImage({ prompt });
}