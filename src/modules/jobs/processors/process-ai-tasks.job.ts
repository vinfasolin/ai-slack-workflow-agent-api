import type { Job } from "bullmq";
import { generateTasksWorkflow } from "../../workflows/tasks.workflow";
import type { AiTextWorkflowJobData } from "../../../types/jobs.types";

export async function processAiTasksJob(job: Job<AiTextWorkflowJobData>) {
  const prompt = job.data.prompt.trim() || "Convert the provided content into actionable tasks.";

  return generateTasksWorkflow(prompt);
}