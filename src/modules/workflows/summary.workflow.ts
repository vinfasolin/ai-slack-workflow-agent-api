import { generateWorkflowText } from "../ai/ai-text.service";
import type { WorkflowResult } from "../../types/workflow.types";

export async function generateSummaryWorkflow(prompt: string): Promise<WorkflowResult> {
  const ai = await generateWorkflowText({
    instructions: [
      "You summarize business and technical conversations for internal teams.",
      "Return: Summary, Decisions, Action Items, Risks, Follow-ups.",
      "Be concise and practical."
    ].join(" "),
    prompt: `Summarize this content:\n\n${prompt}`
  });

  return {
    title: "AI Summary",
    content: ai.content,
    metadata: { model: ai.model, mock: ai.mock }
  };
}