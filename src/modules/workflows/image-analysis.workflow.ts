import { analyzeImageFromUrl } from "../ai/ai-vision.service";
import type { WorkflowResult } from "../../types/workflow.types";

export async function generateImageAnalysisWorkflow(input: {
  imageUrl: string;
  question?: string;
}): Promise<WorkflowResult> {
  const imageUrl = input.imageUrl.trim();

  if (!imageUrl) {
    throw new Error("Image URL is required for image analysis.");
  }

  const question = input.question?.trim();

  const ai = await analyzeImageFromUrl({
    imageUrl,
    question
  });

  return {
    title: "AI Image Analysis",
    content: ai.content,
    metadata: {
      model: ai.model,
      mock: ai.mock
    }
  };
}