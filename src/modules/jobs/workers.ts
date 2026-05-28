import { Worker, type Job } from "bullmq";
import { getRedisConnectionOptions } from "../../config/redis";
import { logger } from "../../shared/logger/logger";
import { QueueName } from "./job-names";
import { processSlackCommandJob } from "./processors/process-slack-command.job";
import { processSlackEventJob } from "./processors/process-slack-event.job";
import { processAiWorkflowJob } from "./processors/ai-workflows.processor";
import type { AiWorkflowJobData } from "../../types/jobs.types";

export function startWorkers() {
  const connection = getRedisConnectionOptions();

  const workers = [
    new Worker(
      QueueName.SlackEvents,
      async (job) => {
        return processSlackEventJob(job);
      },
      { connection, concurrency: 5 }
    ),

    new Worker(
      QueueName.SlackCommands,
      async (job) => {
        return processSlackCommandJob(job);
      },
      { connection, concurrency: 5 }
    ),

    new Worker(
      QueueName.AiWorkflows,
      async (job) => {
        return processAiWorkflowJob(job as Job<AiWorkflowJobData>);
      },
      { connection, concurrency: 3 }
    )
  ];

  for (const worker of workers) {
    worker.on("completed", (job) => {
      logger.info(
        {
          queueName: worker.name,
          jobId: job.id,
          jobName: job.name,
          returnvalue: job.returnvalue
        },
        "Job completed"
      );
    });

    worker.on("failed", (job, error) => {
      logger.error(
        {
          queueName: worker.name,
          jobId: job?.id,
          jobName: job?.name,
          error
        },
        "Job failed"
      );
    });

    worker.on("error", (error) => {
      logger.error(
        {
          queueName: worker.name,
          error
        },
        "Worker error"
      );
    });
  }

  return workers;
}