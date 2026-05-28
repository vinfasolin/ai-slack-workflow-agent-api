import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { slackConfig } from "../../src/config/slack";
import { verifySlackSignature } from "../../src/modules/slack/slack-signature.service";

function createSlackSignature(input: {
  signingSecret: string;
  timestamp: string;
  rawBody: string;
}) {
  const baseString = `v0:${input.timestamp}:${input.rawBody}`;

  return `v0=${crypto
    .createHmac("sha256", input.signingSecret)
    .update(baseString, "utf8")
    .digest("hex")}`;
}

describe("verifySlackSignature", () => {
  it("accepts unsigned requests only when no signing secret is configured", () => {
    const result = verifySlackSignature({ rawBody: "{}" });

    expect(result).toBe(!slackConfig.signingSecret);
  });

  it("accepts valid signed requests when a signing secret is configured", () => {
    if (!slackConfig.signingSecret) {
      return;
    }

    const rawBody = JSON.stringify({ type: "event_callback" });
    const timestamp = Math.floor(Date.now() / 1000).toString();

    const signature = createSlackSignature({
      signingSecret: slackConfig.signingSecret,
      timestamp,
      rawBody
    });

    expect(
      verifySlackSignature({
        rawBody,
        timestamp,
        signature
      })
    ).toBe(true);
  });

  it("rejects unsigned requests when a signing secret is configured", () => {
    if (!slackConfig.signingSecret) {
      return;
    }

    expect(verifySlackSignature({ rawBody: "{}" })).toBe(false);
  });

  it("rejects invalid signatures when a signing secret is configured", () => {
    if (!slackConfig.signingSecret) {
      return;
    }

    const rawBody = JSON.stringify({ type: "event_callback" });
    const timestamp = Math.floor(Date.now() / 1000).toString();

    expect(
      verifySlackSignature({
        rawBody,
        timestamp,
        signature: "v0=invalid"
      })
    ).toBe(false);
  });
});