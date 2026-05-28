import { env } from "../../config/env";
import { truncateText } from "../../shared/utils/text.util";
import { openAiService } from "./openai.service";

export async function generateWorkflowText(input: {
  instructions: string;
  prompt: string;
  maxOutputTokens?: number;
}) {
  const instructions = input.instructions.trim();
  const prompt = truncateText(
    input.prompt.trim() || "Generate a helpful and professional response.",
    env.AI_MAX_TEXT_INPUT_CHARS
  );

  return openAiService.generateText({
    instructions,
    prompt,
    maxOutputTokens: input.maxOutputTokens
  });
}