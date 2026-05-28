import crypto from "node:crypto";
import { env } from "../../config/env";
import { slackConfig } from "../../config/slack";

export function verifySlackSignature(input: {
  timestamp?: string | string[];
  signature?: string | string[];
  rawBody?: string;
}): boolean {
  if (!slackConfig.signingSecret) {
    return env.NODE_ENV !== "production";
  }

  const timestamp = Array.isArray(input.timestamp) ? input.timestamp[0] : input.timestamp;
  const signature = Array.isArray(input.signature) ? input.signature[0] : input.signature;

  if (!timestamp || !signature || !input.rawBody) {
    return false;
  }

  const requestTime = Number(timestamp);
  const fiveMinutesInSeconds = 60 * 5;

  if (!Number.isFinite(requestTime)) {
    return false;
  }

  if (Math.abs(Math.floor(Date.now() / 1000) - requestTime) > fiveMinutesInSeconds) {
    return false;
  }

  const baseString = `v0:${timestamp}:${input.rawBody}`;
  const expectedSignature = `v0=${crypto
    .createHmac("sha256", slackConfig.signingSecret)
    .update(baseString, "utf8")
    .digest("hex")}`;

  return safeCompare(expectedSignature, signature);
}

function safeCompare(expected: string, actual: string): boolean {
  const expectedBuffer = Buffer.from(expected, "utf8");
  const actualBuffer = Buffer.from(actual, "utf8");

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}
