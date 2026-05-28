import OpenAI from "openai";
import { env } from "../../config/env";
import { openaiConfig } from "../../config/openai";

export async function analyzeImageFromUrl(input: { imageUrl: string; question?: string }) {
  if (!env.AI_ALLOW_IMAGE_ANALYSIS) {
    throw new Error("Image analysis is disabled.");
  }

  const model = openaiConfig.visionModel;
  const imageUrl = input.imageUrl.trim();
  const question = normalizeQuestion(input.question);

  if (!imageUrl) {
    throw new Error("Image URL is required for vision analysis.");
  }

  if (!isSupportedImageReference(imageUrl)) {
    throw new Error("Image URL must be an http(s) URL or a data:image base64 URL.");
  }

  if (openaiConfig.mockMode) {
    return {
      model,
      mock: true,
      content: [
        "[MOCK IMAGE ANALYSIS]",
        `Image URL: ${imageUrl}`,
        `Question: ${question}`,
        "",
        "This is a local development response because OPENAI_MOCK_MODE is enabled."
      ].join("\n")
    };
  }

  const client = createOpenAiClient();

  const response = await client.responses.create({
    model,
    instructions: [
      "You are a careful visual analysis assistant.",
      "Analyze only what is visible in the image.",
      "Do not invent details.",
      "If something is unclear, say that it is unclear.",
      "Return a concise and useful answer for an internal Slack workflow."
    ].join(" "),
    input: [
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text: question
          },
          {
            type: "input_image",
            image_url: imageUrl,
            detail: "auto"
          }
        ]
      }
    ],
    max_output_tokens: 900
  });

  const content = response.output_text?.trim();

  if (!content) {
    throw new Error("OpenAI returned an empty image analysis response.");
  }

  return {
    model,
    mock: false,
    content
  };
}

function createOpenAiClient() {
  if (!openaiConfig.apiKey) {
    throw new Error("OPENAI_API_KEY is not configured and OPENAI_MOCK_MODE is disabled.");
  }

  return new OpenAI({ apiKey: openaiConfig.apiKey });
}

function normalizeQuestion(value?: string) {
  const question = value?.replace(/\s+/g, " ").trim() || "What is visible in this image?";

  if (question.length > env.AI_MAX_TEXT_INPUT_CHARS) {
    throw new Error(
      `Image analysis question is too long. Max allowed size is ${env.AI_MAX_TEXT_INPUT_CHARS} characters.`
    );
  }

  return question;
}

function isSupportedImageReference(value: string) {
  if (value.startsWith("data:image/")) {
    return true;
  }

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}