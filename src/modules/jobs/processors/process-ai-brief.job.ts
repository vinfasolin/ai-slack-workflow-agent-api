import type { Job } from "bullmq";
import { generateBriefWorkflow } from "../../workflows/brief.workflow";
import type { AiTextWorkflowJobData } from "../../../types/jobs.types";

export async function processAiBriefJob(job: Job<AiTextWorkflowJobData>) {
  const prompt = job.data.prompt.trim() || "Generate a professional project brief.";

  return generateBriefWorkflow(prompt);
}