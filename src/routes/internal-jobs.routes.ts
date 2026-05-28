import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { aiWorkflowsQueue } from "../modules/jobs/queues";
import { requireInternalToken } from "../shared/security/internal-token.guard";

const queueNameSchema = z.enum(["ai-workflows"]);

const jobParamsSchema = z.object({
  queueName: queueNameSchema,
  jobId: z.string().trim().min(1)
});

const queueParamsSchema = z.object({
  queueName: queueNameSchema
});

const listJobsQuerySchema = z.object({
  status: z
    .enum([
      "completed",
      "failed",
      "delayed",
      "active",
      "waiting",
      "wait",
      "paused",
      "prioritized",
      "waiting-children"
    ])
    .optional(),
  start: z.coerce.number().int().min(0).optional(),
  end: z.coerce.number().int().min(0).optional(),
  asc: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((value) => {
      if (typeof value === "boolean") return value;

      if (typeof value === "string") {
        return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
      }

      return false;
    })
});

export async function internalJobsRoutes(app: FastifyInstance) {
  app.get(
    "/api/internal/jobs/queues",
    { preHandler: requireInternalToken },
    async () => {
      const counts = await aiWorkflowsQueue.getJobCounts(
        "completed",
        "failed",
        "delayed",
        "active",
        "waiting",
        "wait",
        "paused",
        "prioritized",
        "waiting-children"
      );

      return {
        ok: true,
        queues: [
          {
            name: "ai-workflows",
            counts
          }
        ]
      };
    }
  );

  app.get(
    "/api/internal/jobs/:queueName/counts",
    { preHandler: requireInternalToken },
    async (request) => {
      const params = queueParamsSchema.parse(request.params);
      const queue = getQueueByName(params.queueName);

      const counts = await queue.getJobCounts(
        "completed",
        "failed",
        "delayed",
        "active",
        "waiting",
        "wait",
        "paused",
        "prioritized",
        "waiting-children"
      );

      return {
        ok: true,
        queue: params.queueName,
        counts
      };
    }
  );

  app.get(
    "/api/internal/jobs/:queueName",
    { preHandler: requireInternalToken },
    async (request) => {
      const params = queueParamsSchema.parse(request.params);
      const query = listJobsQuerySchema.parse(request.query);
      const queue = getQueueByName(params.queueName);

      const status = query.status ?? "completed";
      const jobs = await queue.getJobs(
        [status],
        query.start ?? 0,
        query.end ?? 20,
        query.asc ?? false
      );

      const serializedJobs = await Promise.all(jobs.map(serializeJob));

      return {
        ok: true,
        queue: params.queueName,
        status,
        jobs: serializedJobs,
        total: serializedJobs.length
      };
    }
  );

  app.get(
    "/api/internal/jobs/:queueName/:jobId",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = jobParamsSchema.parse(request.params);
      const queue = getQueueByName(params.queueName);

      const job = await queue.getJob(params.jobId);

      if (!job) {
        return reply.code(404).send({
          ok: false,
          error: "Job not found.",
          code: "JOB_NOT_FOUND"
        });
      }

      return {
        ok: true,
        queue: params.queueName,
        job: await serializeJob(job)
      };
    }
  );

  app.post(
    "/api/internal/jobs/:queueName/:jobId/retry",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = jobParamsSchema.parse(request.params);
      const queue = getQueueByName(params.queueName);

      const job = await queue.getJob(params.jobId);

      if (!job) {
        return reply.code(404).send({
          ok: false,
          error: "Job not found.",
          code: "JOB_NOT_FOUND"
        });
      }

      const state = await job.getState();

      if (state !== "failed") {
        return reply.code(409).send({
          ok: false,
          error: "Only failed jobs can be retried by this endpoint.",
          code: "JOB_NOT_FAILED",
          state
        });
      }

      await job.retry("failed");

      return {
        ok: true,
        queue: params.queueName,
        jobId: params.jobId,
        retried: true
      };
    }
  );

  app.delete(
    "/api/internal/jobs/:queueName/:jobId",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = jobParamsSchema.parse(request.params);
      const queue = getQueueByName(params.queueName);

      const job = await queue.getJob(params.jobId);

      if (!job) {
        return reply.code(404).send({
          ok: false,
          error: "Job not found.",
          code: "JOB_NOT_FOUND"
        });
      }

      const state = await job.getState();

      if (state === "active") {
        return reply.code(409).send({
          ok: false,
          error: "Active jobs cannot be removed.",
          code: "JOB_ACTIVE",
          state
        });
      }

      await job.remove();

      return {
        ok: true,
        queue: params.queueName,
        jobId: params.jobId,
        removed: true
      };
    }
  );
}

function getQueueByName(queueName: z.infer<typeof queueNameSchema>) {
  if (queueName === "ai-workflows") {
    return aiWorkflowsQueue;
  }

  throw new Error(`Unsupported queue: ${queueName}`);
}

async function serializeJob(job: Awaited<ReturnType<typeof aiWorkflowsQueue.getJob>>) {
  if (!job) {
    return null;
  }

  const state = await job.getState();

  return {
    id: job.id,
    name: job.name,
    queueName: job.queueName,
    state,
    data: job.data,
    progress: job.progress,
    returnvalue: job.returnvalue,
    failedReason: job.failedReason,
    stacktrace: job.stacktrace,
    attemptsMade: job.attemptsMade,
    timestamp: job.timestamp,
    processedOn: job.processedOn,
    finishedOn: job.finishedOn,
    delay: job.delay,
    opts: {
      attempts: job.opts.attempts,
      delay: job.opts.delay,
      backoff: job.opts.backoff,
      removeOnComplete: job.opts.removeOnComplete,
      removeOnFail: job.opts.removeOnFail
    }
  };
}