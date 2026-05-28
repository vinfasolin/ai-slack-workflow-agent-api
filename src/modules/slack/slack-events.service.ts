import type { SlackEventEnvelope } from "../../types/slack.types";
import { slackEventsQueue } from "../jobs/queues";
import { JobName } from "../jobs/job-names";

export async function enqueueSlackEvent(envelope: SlackEventEnvelope) {
  const eventType = envelope.event?.type ?? envelope.type;

  return slackEventsQueue.add(
    JobName.ProcessSlackEvent,
    {
      teamId: envelope.team_id,
      eventId: envelope.event_id,
      eventType,
      payload: envelope
    },
    {
      jobId: envelope.event_id ?? undefined,
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: 100,
      removeOnFail: 100
    }
  );
}
