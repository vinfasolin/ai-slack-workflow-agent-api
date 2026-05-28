import type { Job } from "bullmq";
import { generateSummaryWorkflow } from "../../workflows/summary.workflow";
import type { AiTextWorkflowJobData } from "../../../types/jobs.types";

export async function processAiSummaryJob(job: Job<AiTextWorkflowJobData>) {
  const prompt = job.data.prompt.trim() || "Summarize the provided content.";

  return generateSummaryWorkflow(prompt);
}