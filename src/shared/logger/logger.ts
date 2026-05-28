import pino from "pino";
import { env } from "../../config/env";

export const logger = pino({
  level: env.LOG_LEVEL,
  base: {
    service: "ai-slack-workflow-agent",
    environment: env.NODE_ENV
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  serializers: {
    err: pino.stdSerializers.err,
    error: pino.stdSerializers.err
  },
  redact: {
    censor: "[REDACTED]",
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers.x-api-token",
      "request.headers.authorization",
      "request.headers.cookie",
      "request.headers.x-api-token",
      "headers.authorization",
      "headers.cookie",
      "headers.x-api-token",
      "authorization",
      "cookie",
      "x-api-token",
      "token",
      "apiToken",
      "api_key",
      "apiKey",
      "accessToken",
      "access_token",
      "botToken",
      "bot_token",
      "slackBotToken",
      "slackSigningSecret",
      "signingSecret",
      "clientSecret",
      "client_secret",
      "password",
      "secret"
    ]
  }
});