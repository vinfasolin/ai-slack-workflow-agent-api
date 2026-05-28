import type { SlackSlashCommandBody } from "../../types/slack.types";
import { JobName } from "../jobs/job-names";
import { slackCommandsQueue } from "../jobs/queues";

export async function enqueueSlackCommand(body: SlackSlashCommandBody) {
  const jobId = body.trigger_id
    ? `slack-command-${sanitizeJobId(body.team_id)}-${sanitizeJobId(body.trigger_id)}`
    : undefined;

  return slackCommandsQueue.add(
    JobName.ProcessSlackCommand,
    {
      teamId: body.team_id,
      channelId: body.channel_id,
      userId: body.user_id,
      command: body.command,
      text: body.text ?? "",
      responseUrl: body.response_url,
      triggerId: body.trigger_id
    },
    {
      jobId,
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: 100,
      removeOnFail: 100
    }
  );
}

function sanitizeJobId(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}