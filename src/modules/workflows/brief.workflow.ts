import { generateWorkflowText } from "../ai/ai-text.service";
import type { WorkflowResult } from "../../types/workflow.types";

export async function generateBriefWorkflow(prompt: string): Promise<WorkflowResult> {
  const ai = await generateWorkflowText({
    instructions: [
      "You are an AI workflow assistant for a US-based digital agency.",
      "Create concise, structured, actionable project briefs.",
      "Use clear headings, bullets, risks, technical checklist and next steps.",
      "Do not invent external facts."
    ].join(" "),
    prompt: `Create a professional agency project brief from this input:\n\n${prompt}`
  });

  return {
    title: "AI Project Brief",
    content: ai.content,
    metadata: { model: ai.model, mock: ai.mock }
  };
}