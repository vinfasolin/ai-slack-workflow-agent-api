import type { Job } from "bullmq";
import { generateBriefWorkflow } from "../../workflows/brief.workflow";
import { generateSummaryWorkflow } from "../../workflows/summary.workflow";
import { generateTasksWorkflow } from "../../workflows/tasks.workflow";
import { slackWebService } from "../../slack/slack-web.service";
import type { SlackCommandJobData } from "../../../types/jobs.types";
import type { WorkflowResult } from "../../../types/workflow.types";

export async function processSlackCommandJob(job: Job<SlackCommandJobData>) {
  const { command, text, responseUrl, channelId } = job.data;

  const normalizedCommand = command.trim().toLowerCase();
  const inputText = text?.trim() ?? "";

  let result: WorkflowResult;

  switch (normalizedCommand) {
    case "/ai-summary":
      result = await generateSummaryWorkflow(inputText);
      break;

    case "/ai-tasks":
      result = await generateTasksWorkflow(inputText);
      break;

    case "/ai-brief":
      result = await generateBriefWorkflow(inputText);
      break;

    default:
      result = {
        title: "Unsupported command",
        content: [
          `The command \`${command}\` is not supported yet.`,
          "",
          "Available commands:",
          "- `/ai-brief`",
          "- `/ai-summary`",
          "- `/ai-tasks`"
        ].join("\n"),
        metadata: {
          command,
          text: inputText
        }
      };
      break;
  }

  const slackText = `*${result.title}*\n\n${result.content}`;

  if (responseUrl) {
    await slackWebService.respondToResponseUrl(responseUrl, slackText);
    return result;
  }

  if (channelId) {
    await slackWebService.postMessage({
      channel: channelId,
      text: slackText
    });
  }

  return result;
}