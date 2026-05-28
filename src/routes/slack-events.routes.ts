import type { FastifyInstance } from "fastify";
import { verifySlackSignature } from "../modules/slack/slack-signature.service";
import { enqueueSlackEvent } from "../modules/slack/slack-events.service";
import type { SlackEventEnvelope } from "../types/slack.types";

export async function slackEventsRoutes(app: FastifyInstance) {
  app.post("/slack/events", { config: { rawBody: true } }, async (request, reply) => {
    const rawBody =
      typeof request.rawBody === "string"
        ? request.rawBody
        : request.rawBody?.toString("utf8");

    const isValid = verifySlackSignature({
      timestamp: request.headers["x-slack-request-timestamp"],
      signature: request.headers["x-slack-signature"],
      rawBody
    });

    if (!isValid) {
      return reply.code(401).send({ ok: false, error: "Invalid Slack signature." });
    }

    const body = request.body as SlackEventEnvelope;

    if (body.type === "url_verification" && body.challenge) {
      return reply.send({ challenge: body.challenge });
    }

    await enqueueSlackEvent(body);

    return reply.code(200).send({ ok: true });
  });
}