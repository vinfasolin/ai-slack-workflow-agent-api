import { WebClient } from "@slack/web-api";
import { slackConfig } from "../../config/slack";
import { logger } from "../../shared/logger/logger";

class SlackWebService {
  private readonly client: WebClient | null;

  constructor() {
    this.client = slackConfig.botToken ? new WebClient(slackConfig.botToken) : null;
  }

  async postMessage(input: { channel: string; text: string; threadTs?: string }) {
    if (!this.client) {
      logger.warn({ input }, "slack_bot_token_missing_mock_post_message");
      return { ok: true, mock: true };
    }

    return this.client.chat.postMessage({
      channel: input.channel,
      text: input.text,
      thread_ts: input.threadTs
    });
  }

  async respondToResponseUrl(responseUrl: string, text: string) {
    const response = await fetch(responseUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        response_type: "in_channel",
        text
      })
    });

    if (!response.ok) {
      throw new Error(`Slack response_url failed with status ${response.status}.`);
    }
  }
}

export const slackWebService = new SlackWebService();
