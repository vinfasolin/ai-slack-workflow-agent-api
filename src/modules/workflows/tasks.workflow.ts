import { generateWorkflowText } from "../ai/ai-text.service";
import type { WorkflowResult } from "../../types/workflow.types";

export async function generateTasksWorkflow(prompt: string): Promise<WorkflowResult> {
  const ai = await generateWorkflowText({
    instructions: [
      "You convert briefs and conversations into actionable tasks for a delivery team.",
      "For each task include: title, description, priority, acceptance criteria and dependencies when relevant.",
      "Keep output practical and implementation-oriented."
    ].join(" "),
    prompt: `Create actionable tasks from this input:\n\n${prompt}`
  });

  return {
    title: "AI Task List",
    content: ai.content,
    metadata: { model: ai.model, mock: ai.mock }
  };
}
