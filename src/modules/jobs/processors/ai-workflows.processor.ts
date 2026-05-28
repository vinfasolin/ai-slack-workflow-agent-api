import fs from "node:fs/promises";
import path from "node:path";
import OpenAI from "openai";
import type { Job } from "bullmq";
import { openaiConfig } from "../../../config/openai";
import { JobName } from "../job-names";
import { generateBriefWorkflow } from "../../workflows/brief.workflow";
import { generateSummaryWorkflow } from "../../workflows/summary.workflow";
import { generateTasksWorkflow } from "../../workflows/tasks.workflow";
import { generateImageAnalysisWorkflow } from "../../workflows/image-analysis.workflow";
import { generateImage } from "../../ai/ai-image.service";
import { transcribeAudioFile } from "../../ai/ai-audio.service";
import type { AiWorkflowJobData } from "../../../types/jobs.types";

type AiWorkflowJobResult = {
  type: string;
  title: string;
  result: unknown;
  metadata: {
    jobId: string | number | undefined;
    jobName: string;
    processedAt: string;
  };
};

type AiTextJobData = Extract<AiWorkflowJobData, { type: "brief" | "summary" | "tasks" | "image" }>;
type AiImageJobData = Extract<AiWorkflowJobData, { type: "image" }>;
type AiImageAnalysisJobData = Extract<AiWorkflowJobData, { type: "image-analysis" }>;
type AiAudioTranscriptionJobData = Extract<AiWorkflowJobData, { type: "audio-transcription" }>;
type AiSpeechJobData = Extract<AiWorkflowJobData, { type: "speech" }>;

export async function processAiWorkflowJob(
  job: Job<AiWorkflowJobData>
): Promise<AiWorkflowJobResult> {
  switch (job.name) {
    case JobName.ProcessAiBrief:
      return processAiBriefJob(job as Job<AiTextJobData>);

    case JobName.ProcessAiSummary:
      return processAiSummaryJob(job as Job<AiTextJobData>);

    case JobName.ProcessAiTasks:
      return processAiTasksJob(job as Job<AiTextJobData>);

    case JobName.ProcessAiImage:
      return processAiImageJob(job as Job<AiImageJobData>);

    case JobName.ProcessAiImageAnalysis:
      return processAiImageAnalysisJob(job as Job<AiImageAnalysisJobData>);

    case JobName.ProcessAiAudioTranscription:
      return processAiAudioTranscriptionJob(job as Job<AiAudioTranscriptionJobData>);

    case JobName.ProcessAiSpeech:
      return processAiSpeechJob(job as Job<AiSpeechJobData>);

    default:
      throw new Error(`Unsupported AI workflow job: ${job.name}`);
  }
}

export async function processAiBriefJob(
  job: Job<AiTextJobData>
): Promise<AiWorkflowJobResult> {
  const prompt = getPrompt(job.data);
  const result = await generateBriefWorkflow(prompt);

  return buildJobResult({
    job,
    type: "brief",
    title: result.title,
    result
  });
}

export async function processAiSummaryJob(
  job: Job<AiTextJobData>
): Promise<AiWorkflowJobResult> {
  const prompt = getPrompt(job.data);
  const result = await generateSummaryWorkflow(prompt);

  return buildJobResult({
    job,
    type: "summary",
    title: result.title,
    result
  });
}

export async function processAiTasksJob(
  job: Job<AiTextJobData>
): Promise<AiWorkflowJobResult> {
  const prompt = getPrompt(job.data);
  const result = await generateTasksWorkflow(prompt);

  return buildJobResult({
    job,
    type: "tasks",
    title: result.title,
    result
  });
}

export async function processAiImageJob(
  job: Job<AiImageJobData>
): Promise<AiWorkflowJobResult> {
  const prompt = getPrompt(job.data);

  const result = await generateImage({
    prompt
  });

  return buildJobResult({
    job,
    type: "image",
    title: "AI Image Generation",
    result
  });
}

export async function processAiImageAnalysisJob(
  job: Job<AiImageAnalysisJobData>
): Promise<AiWorkflowJobResult> {
  if (!job.data.imageUrl) {
    throw new Error("imageUrl is required for image analysis jobs.");
  }

  const result = await generateImageAnalysisWorkflow({
    imageUrl: job.data.imageUrl,
    question: optionalString(job.data.question)
  });

  return buildJobResult({
    job,
    type: "image-analysis",
    title: result.title,
    result
  });
}

export async function processAiAudioTranscriptionJob(
  job: Job<AiAudioTranscriptionJobData>
): Promise<AiWorkflowJobResult> {
  if (!job.data.filePath) {
    throw new Error("filePath is required for audio transcription jobs.");
  }

  const result = await transcribeAudioFile({
    filePath: job.data.filePath,
    language: optionalString(job.data.language)
  });

  return buildJobResult({
    job,
    type: "audio-transcription",
    title: "AI Audio Transcription",
    result
  });
}

export async function processAiSpeechJob(
  job: Job<AiSpeechJobData>
): Promise<AiWorkflowJobResult> {
  if (!job.data.text?.trim()) {
    throw new Error("text is required for speech jobs.");
  }

  const result = await generateSpeechFile({
    text: job.data.text,
    instructions: optionalString(job.data.instructions),
    outputDir: optionalString(job.data.outputDir),
    filenamePrefix: optionalString(job.data.filenamePrefix)
  });

  return buildJobResult({
    job,
    type: "speech",
    title: "AI Speech Generation",
    result
  });
}

async function generateSpeechFile(input: {
  text: string;
  instructions?: string;
  outputDir?: string;
  filenamePrefix?: string;
}) {
  const model = openaiConfig.ttsModel || "gpt-4o-mini-tts";
  const voice = openaiConfig.ttsVoice || "alloy";
  const format = openaiConfig.ttsFormat || "mp3";

  const outputDir = input.outputDir?.trim() || "storage/generated/audio";
  const filenamePrefix = sanitizeFilenamePrefix(input.filenamePrefix ?? "speech");
  const outputPath = path.join(outputDir, `${filenamePrefix}-${Date.now()}.${format}`);

  await fs.mkdir(outputDir, { recursive: true });

  if (openaiConfig.mockMode || !openaiConfig.apiKey) {
    await fs.writeFile(
      outputPath,
      [
        "[MOCK SPEECH]",
        `Model: ${model}`,
        `Voice: ${voice}`,
        `Format: ${format}`,
        "",
        "Text:",
        input.text,
        "",
        "Instructions:",
        input.instructions ?? ""
      ].join("\n"),
      "utf8"
    );

    return {
      model,
      voice,
      format,
      mock: true,
      path: outputPath
    };
  }

  const client = new OpenAI({ apiKey: openaiConfig.apiKey });

  const speechRequest: Record<string, unknown> = {
    model,
    voice,
    input: input.text,
    response_format: format
  };

  if (input.instructions) {
    speechRequest.instructions = input.instructions;
  }

  const response = await client.audio.speech.create(speechRequest as never);
  const audioBuffer = Buffer.from(await response.arrayBuffer());

  await fs.writeFile(outputPath, audioBuffer);

  return {
    model,
    voice,
    format,
    mock: false,
    path: outputPath
  };
}

function buildJobResult(input: {
  job: Job;
  type: string;
  title: string;
  result: unknown;
}): AiWorkflowJobResult {
  return {
    type: input.type,
    title: input.title,
    result: input.result,
    metadata: {
      jobId: input.job.id,
      jobName: input.job.name,
      processedAt: new Date().toISOString()
    }
  };
}

function getPrompt(data: AiWorkflowJobData): string {
  if ("prompt" in data && typeof data.prompt === "string" && data.prompt.trim()) {
    return data.prompt;
  }

  throw new Error("prompt is required for this AI workflow job.");
}

function optionalString(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : undefined;
}

function sanitizeFilenamePrefix(value: string): string {
  const sanitized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return sanitized || "speech";
}