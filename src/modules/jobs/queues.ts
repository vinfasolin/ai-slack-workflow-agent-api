import { Queue, type JobsOptions, type QueueOptions } from "bullmq";
import { getRedisConnectionOptions } from "../../config/redis";
import { QueueName } from "./job-names";

const defaultJobOptions: JobsOptions = {
  attempts: 3,
  backoff: {
    type: "exponential",
    delay: 5000
  },
  removeOnComplete: 100,
  removeOnFail: 500
};

const defaultQueueOptions: QueueOptions = {
  connection: getRedisConnectionOptions(),
  defaultJobOptions
};

export const slackEventsQueue = new Queue(QueueName.SlackEvents, defaultQueueOptions);

export const slackCommandsQueue = new Queue(QueueName.SlackCommands, defaultQueueOptions);

export const aiWorkflowsQueue = new Queue(QueueName.AiWorkflows, defaultQueueOptions);

export const slackResponsesQueue = new Queue(QueueName.SlackResponses, defaultQueueOptions);

const queues = [
  slackEventsQueue,
  slackCommandsQueue,
  aiWorkflowsQueue,
  slackResponsesQueue
];

export async function closeQueues() {
  await Promise.all(queues.map((queue) => queue.close()));
}