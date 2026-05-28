import type { FastifyInstance } from "fastify";
import { verifySlackSignature } from "../modules/slack/slack-signature.service";
import { handleSlackInteraction } from "../modules/slack/slack-interactions.service";

export async function slackInteractionsRoutes(app: FastifyInstance) {
  app.post("/slack/interactions", { config: { rawBody: true } }, async (request, reply) => {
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

    try {
      const body = request.body as { payload?: string };
      const payload = typeof body.payload === "string" ? JSON.parse(body.payload) : body;

      await handleSlackInteraction(payload);

      return reply.code(200).send({ ok: true });
    } catch {
      return reply.code(400).send({
        ok: false,
        error: "Invalid Slack interaction payload."
      });
    }
  });
}