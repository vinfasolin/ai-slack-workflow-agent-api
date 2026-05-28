import type { Job } from "bullmq";
import { generateBriefWorkflow } from "../../workflows/brief.workflow";
import { generateSummaryWorkflow } from "../../workflows/summary.workflow";
import { generateTasksWorkflow } from "../../workflows/tasks.workflow";
import { slackWebService } from "../../slack/slack-web.service";
import type { SlackEventEnvelope } from "../../../types/slack.types";
import type { SlackEventJobData } from "../../../types/jobs.types";
import type { WorkflowResult } from "../../../types/workflow.types";

export async function processSlackEventJob(job: Job<SlackEventJobData>) {
  const envelope = job.data.payload as SlackEventEnvelope;
  const event = envelope.event;

  if (!event || event.type !== "app_mention") {
    return { skipped: true, reason: "Unsupported event type for MVP." };
  }

  if (event.bot_id) {
    return { skipped: true, reason: "Bot event ignored." };
  }

  const rawText = typeof event.text === "string" ? event.text : "";
  const text = normalizeMentionText(rawText);

  const channel = typeof event.channel === "string" ? event.channel : undefined;
  const threadTs =
    typeof event.thread_ts === "string"
      ? event.thread_ts
      : typeof event.ts === "string"
        ? event.ts
        : undefined;

  if (!channel) {
    return { skipped: true, reason: "Missing Slack channel." };
  }

  const result = await runMentionWorkflow(text);

  await slackWebService.postMessage({
    channel,
    threadTs,
    text: `*${result.title}*\n\n${result.content}`
  });

  return result;
}

async function runMentionWorkflow(text: string): Promise<WorkflowResult> {
  const normalizedText = text.toLowerCase();

  if (!text) {
    return {
      title: "How can I help?",
      content: [
        "Mention me with one of these intents:",
        "",
        "- `brief`: generate a project brief",
        "- `summary`: summarize content",
        "- `tasks`: convert content into actionable tasks"
      ].join("\n"),
      metadata: {
        reason: "empty_mention"
      }
    };
  }

  if (normalizedText.includes("task") || normalizedText.includes("todo") || normalizedText.includes("action item")) {
    return generateTasksWorkflow(text);
  }

  if (normalizedText.includes("brief") || normalizedText.includes("project brief")) {
    return generateBriefWorkflow(text);
  }

  return generateSummaryWorkflow(text);
}

function normalizeMentionText(text: string) {
  return text
    .replace(/<@[A-Z0-9]+>/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}