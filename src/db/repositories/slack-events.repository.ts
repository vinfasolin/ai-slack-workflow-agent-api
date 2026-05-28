import { getDb } from "../client";
import { slackCommands, slackEvents } from "../schema";

export async function saveSlackEvent(input: {
  slackEventId?: string | null;
  teamId?: string | null;
  eventType: string;
  payloadJson: unknown;
}) {
  const eventType = input.eventType.trim();

  if (!eventType) {
    throw new Error("eventType is required to save a Slack event.");
  }

  const [event] = await getDb()
    .insert(slackEvents)
    .values({
      slackEventId: input.slackEventId?.trim() || null,
      teamId: input.teamId?.trim() || null,
      eventType,
      payloadJson: input.payloadJson
    })
    .onConflictDoNothing()
    .returning();

  return event ?? null;
}

export async function saveSlackCommand(input: {
  teamId: string;
  channelId: string;
  userId: string;
  command: string;
  text?: string | null;
  payloadJson: unknown;
}) {
  const teamId = input.teamId.trim();
  const channelId = input.channelId.trim();
  const userId = input.userId.trim();
  const command = input.command.trim();

  if (!teamId) {
    throw new Error("teamId is required to save a Slack command.");
  }

  if (!channelId) {
    throw new Error("channelId is required to save a Slack command.");
  }

  if (!userId) {
    throw new Error("userId is required to save a Slack command.");
  }

  if (!command) {
    throw new Error("command is required to save a Slack command.");
  }

  const [savedCommand] = await getDb()
    .insert(slackCommands)
    .values({
      teamId,
      channelId,
      userId,
      command,
      text: input.text?.trim() || null,
      payloadJson: input.payloadJson
    })
    .returning();

  return savedCommand;
}