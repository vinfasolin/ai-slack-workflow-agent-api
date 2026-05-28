import { env } from "./env";

export const openaiConfig = {
  apiKey: env.OPENAI_API_KEY,
  mockMode: env.OPENAI_MOCK_MODE,

  textModel: env.OPENAI_TEXT_MODEL,
  visionModel: env.OPENAI_VISION_MODEL,
  imageModel: env.OPENAI_IMAGE_MODEL,

  transcriptionModel: env.OPENAI_TRANSCRIPTION_MODEL,

  ttsModel: env.OPENAI_TTS_MODEL,
  ttsVoice: env.OPENAI_TTS_VOICE,
  ttsFormat: env.OPENAI_TTS_FORMAT,

  embeddingModel: env.OPENAI_EMBEDDING_MODEL,
  embeddingDimensions: env.OPENAI_EMBEDDING_DIMENSIONS
};