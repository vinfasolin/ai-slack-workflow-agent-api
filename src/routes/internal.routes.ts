import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../config/env";
import { requireInternalToken } from "../shared/security/internal-token.guard";
import { aiWorkflowsQueue } from "../modules/jobs/queues";
import { JobName } from "../modules/jobs/job-names";
import type { AiWorkflowJobData } from "../types/jobs.types";

const workflowRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(env.AI_MAX_TEXT_INPUT_CHARS)
});

const imageAnalysisRequestSchema = z.object({
  imageUrl: z.string().trim().url(),
  question: z.string().trim().min(1).max(env.AI_MAX_TEXT_INPUT_CHARS).optional()
});

const audioTranscriptionRequestSchema = z.object({
  filePath: z.string().trim().min(1),
  language: z.string().trim().min(2).max(20).optional()
});

const speechRequestSchema = z.object({
  text: z.string().trim().min(1).max(env.AI_MAX_TEXT_INPUT_CHARS),
  instructions: z.string().trim().min(1).max(env.AI_MAX_TEXT_INPUT_CHARS).optional(),
  outputDir: z.string().trim().min(1).optional(),
  filenamePrefix: z.string().trim().min(1).max(80).optional()
});

export async function internalRoutes(app: FastifyInstance) {
  app.get("/api/status", { preHandler: requireInternalToken }, async () => ({
    ok: true,
    service: "ai-slack-workflow-agent",
    basePath: env.APP_BASE_PATH || null,
    publicBaseUrl: env.PUBLIC_BASE_URL,
    redisUrlConfigured: Boolean(env.REDIS_URL),
    databaseConfigured: Boolean(env.DATABASE_URL),
    slackConfigured: Boolean(env.SLACK_BOT_TOKEN && env.SLACK_SIGNING_SECRET),
    openAiConfigured: Boolean(env.OPENAI_API_KEY),
    openAiMockMode: env.OPENAI_MOCK_MODE,
    aiCapabilities: {
      imageGeneration: env.AI_ALLOW_IMAGE_GENERATION,
      imageAnalysis: env.AI_ALLOW_IMAGE_ANALYSIS,
      audioTranscription: env.AI_ALLOW_AUDIO_TRANSCRIPTION,
      audioGeneration: env.AI_ALLOW_AUDIO_GENERATION,
      semanticPromptSearch: env.AI_ALLOW_SEMANTIC_PROMPT_SEARCH
    },
    embeddings: {
      model: env.OPENAI_EMBEDDING_MODEL,
      dimensions: env.OPENAI_EMBEDDING_DIMENSIONS,
      vectorStorageMode: env.VECTOR_INDEX_STORAGE_MODE,
      vectorIndexVersion: env.VECTOR_INDEX_VERSION,
      searchTopK: env.VECTOR_SEARCH_TOP_K,
      minScore: env.VECTOR_SEARCH_MIN_SCORE
    }
  }));

  app.post("/api/internal/workflows/brief", { preHandler: requireInternalToken }, async (request, reply) => {
    const body = workflowRequestSchema.parse(request.body);

    const jobData = {
      type: "brief",
      prompt: body.prompt
    } satisfies AiWorkflowJobData;

    const job = await aiWorkflowsQueue.add(JobName.ProcessAiBrief, jobData);

    return reply.code(202).send({
      ok: true,
      jobId: job.id,
      queue: "ai-workflows",
      type: "brief"
    });
  });

  app.post("/api/internal/workflows/summary", { preHandler: requireInternalToken }, async (request, reply) => {
    const body = workflowRequestSchema.parse(request.body);

    const jobData = {
      type: "summary",
      prompt: body.prompt
    } satisfies AiWorkflowJobData;

    const job = await aiWorkflowsQueue.add(JobName.ProcessAiSummary, jobData);

    return reply.code(202).send({
      ok: true,
      jobId: job.id,
      queue: "ai-workflows",
      type: "summary"
    });
  });

  app.post("/api/internal/workflows/tasks", { preHandler: requireInternalToken }, async (request, reply) => {
    const body = workflowRequestSchema.parse(request.body);

    const jobData = {
      type: "tasks",
      prompt: body.prompt
    } satisfies AiWorkflowJobData;

    const job = await aiWorkflowsQueue.add(JobName.ProcessAiTasks, jobData);

    return reply.code(202).send({
      ok: true,
      jobId: job.id,
      queue: "ai-workflows",
      type: "tasks"
    });
  });

  app.post("/api/internal/workflows/image", { preHandler: requireInternalToken }, async (request, reply) => {
    if (!env.AI_ALLOW_IMAGE_GENERATION) {
      return reply.code(403).send({
        ok: false,
        error: "Image generation is disabled."
      });
    }

    const body = workflowRequestSchema.parse(request.body);

    const jobData = {
      type: "image",
      prompt: body.prompt
    } satisfies AiWorkflowJobData;

    const job = await aiWorkflowsQueue.add(JobName.ProcessAiImage, jobData);

    return reply.code(202).send({
      ok: true,
      jobId: job.id,
      queue: "ai-workflows",
      type: "image"
    });
  });

  app.post("/api/internal/workflows/image-analysis", { preHandler: requireInternalToken }, async (request, reply) => {
    if (!env.AI_ALLOW_IMAGE_ANALYSIS) {
      return reply.code(403).send({
        ok: false,
        error: "Image analysis is disabled."
      });
    }

    const body = imageAnalysisRequestSchema.parse(request.body);

    const jobData = {
      type: "image-analysis",
      imageUrl: body.imageUrl,
      question: body.question
    } satisfies AiWorkflowJobData;

    const job = await aiWorkflowsQueue.add(JobName.ProcessAiImageAnalysis, jobData);

    return reply.code(202).send({
      ok: true,
      jobId: job.id,
      queue: "ai-workflows",
      type: "image-analysis"
    });
  });

  app.post(
    "/api/internal/workflows/audio-transcription",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      if (!env.AI_ALLOW_AUDIO_TRANSCRIPTION) {
        return reply.code(403).send({
          ok: false,
          error: "Audio transcription is disabled."
        });
      }

      const body = audioTranscriptionRequestSchema.parse(request.body);

      const jobData = {
        type: "audio-transcription",
        filePath: body.filePath,
        language: body.language
      } satisfies AiWorkflowJobData;

      const job = await aiWorkflowsQueue.add(JobName.ProcessAiAudioTranscription, jobData);

      return reply.code(202).send({
        ok: true,
        jobId: job.id,
        queue: "ai-workflows",
        type: "audio-transcription"
      });
    }
  );

  app.post("/api/internal/workflows/speech", { preHandler: requireInternalToken }, async (request, reply) => {
    if (!env.AI_ALLOW_AUDIO_GENERATION) {
      return reply.code(403).send({
        ok: false,
        error: "Audio generation is disabled."
      });
    }

    const body = speechRequestSchema.parse(request.body);

    const jobData = {
      type: "speech",
      text: body.text,
      instructions: body.instructions,
      outputDir: body.outputDir,
      filenamePrefix: body.filenamePrefix
    } satisfies AiWorkflowJobData;

    const job = await aiWorkflowsQueue.add(JobName.ProcessAiSpeech, jobData);

    return reply.code(202).send({
      ok: true,
      jobId: job.id,
      queue: "ai-workflows",
      type: "speech"
    });
  });
}