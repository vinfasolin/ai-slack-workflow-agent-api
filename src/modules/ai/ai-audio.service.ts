import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import OpenAI from "openai";
import { env } from "../../config/env";
import { openaiConfig } from "../../config/openai";
import {
  createTimestampedFilename,
  ensureDirectory,
  resolveProjectPath
} from "../../shared/utils/files";

const BYTES_PER_MB = 1024 * 1024;

const TTS_VOICES = [
  "alloy",
  "ash",
  "ballad",
  "coral",
  "echo",
  "fable",
  "nova",
  "onyx",
  "sage",
  "shimmer",
  "verse"
] as const;

const MIME_TYPE_BY_TTS_FORMAT = {
  mp3: "audio/mpeg",
  opus: "audio/opus",
  aac: "audio/aac",
  flac: "audio/flac",
  wav: "audio/wav",
  pcm: "audio/pcm"
} as const;

type TtsVoice = (typeof TTS_VOICES)[number];
type TtsFormat = keyof typeof MIME_TYPE_BY_TTS_FORMAT;

export async function transcribeAudioFile(input: { filePath: string; language?: string }) {
  if (!env.AI_ALLOW_AUDIO_TRANSCRIPTION) {
    throw new Error("Audio transcription is disabled.");
  }

  const model = openaiConfig.transcriptionModel;
  const filePath = input.filePath.trim();
  const language = input.language?.trim() || undefined;

  if (!filePath) {
    throw new Error("Audio file path is required for transcription.");
  }

  if (openaiConfig.mockMode) {
    return {
      model,
      mock: true,
      text: `[MOCK TRANSCRIPTION] Audio file received: ${filePath}`
    };
  }

  await ensureAudioFileIsReadable(filePath);

  const client = createOpenAiClient();

  const transcription = await client.audio.transcriptions.create({
    file: fs.createReadStream(filePath),
    model,
    ...(language ? { language } : {})
  });

  return {
    model,
    mock: false,
    text: transcription.text?.trim() ?? ""
  };
}

export async function generateSpeechAudioFile(input: {
  text: string;
  instructions?: string | null;
  outputDir?: string | null;
  filenamePrefix?: string | null;
}) {
  if (!env.AI_ALLOW_AUDIO_GENERATION) {
    throw new Error("Audio generation is disabled.");
  }

  const model = openaiConfig.ttsModel;
  const text = normalizeSpeechText(input.text);
  const instructions = input.instructions?.trim() || undefined;
  const voice = normalizeTtsVoice(openaiConfig.ttsVoice);
  const format = normalizeTtsFormat(openaiConfig.ttsFormat);
  const mimeType = MIME_TYPE_BY_TTS_FORMAT[format];

  const outputDirectory = resolveProjectPath(
    input.outputDir?.trim() || env.GENERATED_FILES_DIR,
    "audio"
  );

  await ensureDirectory(outputDirectory);

  const filename = createTimestampedFilename(
    input.filenamePrefix?.trim() || "speech",
    format
  );

  const outputPath = path.join(outputDirectory, filename);

  if (openaiConfig.mockMode) {
    const mockPath = outputPath.replace(/\.[^.]+$/, ".txt");

    await fsPromises.writeFile(
      mockPath,
      [
        "[MOCK SPEECH GENERATION]",
        `model=${model}`,
        `voice=${voice}`,
        `format=${format}`,
        instructions ? `instructions=${instructions}` : null,
        "",
        text
      ]
        .filter(Boolean)
        .join("\n"),
      "utf8"
    );

    return {
      model,
      voice,
      format: "txt",
      mimeType: "text/plain",
      mock: true,
      filePath: mockPath,
      sizeBytes: Buffer.byteLength(text, "utf8")
    };
  }

  const client = createOpenAiClient();

  const speech = await client.audio.speech.create({
    model,
    voice,
    input: text,
    response_format: format,
    ...(instructions ? { instructions } : {})
  });

  const audioBuffer = Buffer.from(await speech.arrayBuffer());

  await fsPromises.writeFile(outputPath, audioBuffer);

  return {
    model,
    voice,
    format,
    mimeType,
    mock: false,
    filePath: outputPath,
    sizeBytes: audioBuffer.byteLength
  };
}

function createOpenAiClient() {
  if (!openaiConfig.apiKey) {
    throw new Error("OPENAI_API_KEY is not configured and OPENAI_MOCK_MODE is disabled.");
  }

  return new OpenAI({ apiKey: openaiConfig.apiKey });
}

async function ensureAudioFileIsReadable(filePath: string) {
  let stat: fs.Stats;

  try {
    stat = await fsPromises.stat(filePath);
  } catch {
    throw new Error(`Audio file not found or not readable: ${filePath}`);
  }

  if (!stat.isFile()) {
    throw new Error(`Audio path is not a file: ${filePath}`);
  }

  const maxBytes = env.AI_MAX_AUDIO_INPUT_MB * BYTES_PER_MB;

  if (stat.size > maxBytes) {
    throw new Error(
      `Audio file is too large. Max allowed size is ${env.AI_MAX_AUDIO_INPUT_MB} MB.`
    );
  }

  return stat;
}

function normalizeSpeechText(value: string) {
  const text = value.replace(/\s+/g, " ").trim();

  if (!text) {
    throw new Error("Text is required for speech generation.");
  }

  if (text.length > env.AI_MAX_TEXT_INPUT_CHARS) {
    throw new Error(
      `Text is too long for speech generation. Max allowed size is ${env.AI_MAX_TEXT_INPUT_CHARS} characters.`
    );
  }

  return text;
}

function normalizeTtsVoice(value: string): TtsVoice {
  const voice = value.trim().toLowerCase();

  if ((TTS_VOICES as readonly string[]).includes(voice)) {
    return voice as TtsVoice;
  }

  return "alloy";
}

function normalizeTtsFormat(value: string): TtsFormat {
  const format = value.trim().toLowerCase();

  if (format in MIME_TYPE_BY_TTS_FORMAT) {
    return format as TtsFormat;
  }

  return "mp3";
}