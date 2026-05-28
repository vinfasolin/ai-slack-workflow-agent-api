import fs from "node:fs/promises";
import path from "node:path";
import OpenAI from "openai";
import { openaiConfig } from "../../config/openai";

export async function generateImage(input: { prompt: string; outputDir?: string }) {
  const model = openaiConfig.imageModel;
  const prompt = input.prompt?.trim() || "Generate a professional image based on the provided request.";
  const outputDir = input.outputDir ?? "storage/generated/images";

  await fs.mkdir(outputDir, { recursive: true });

  if (openaiConfig.mockMode) {
    const outputPath = path.join(outputDir, `mock-image-${Date.now()}.txt`);
    await fs.writeFile(outputPath, `[MOCK IMAGE]\nPrompt: ${prompt}\n`, "utf8");

    return {
      model,
      mock: true,
      path: outputPath
    };
  }

  if (!openaiConfig.apiKey) {
    throw new Error("OPENAI_API_KEY is not configured and OPENAI_MOCK_MODE is disabled.");
  }

  const client = new OpenAI({ apiKey: openaiConfig.apiKey });

  const response = await client.images.generate({
    model,
    prompt,
    size: "1024x1024"
  });

  const image = response.data?.[0];

  if (!image) {
    throw new Error("OpenAI image generation returned no image.");
  }

  if (image.b64_json) {
    const outputPath = path.join(outputDir, `image-${Date.now()}.png`);
    const buffer = Buffer.from(image.b64_json, "base64");

    await fs.writeFile(outputPath, buffer);

    return {
      model,
      mock: false,
      path: outputPath,
      url: null,
      b64Json: null
    };
  }

  if (image.url) {
    return {
      model,
      mock: false,
      path: null,
      url: image.url,
      b64Json: null
    };
  }

  throw new Error("OpenAI image generation returned neither b64_json nor url.");
}