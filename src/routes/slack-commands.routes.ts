import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { verifySlackSignature } from "../modules/slack/slack-signature.service";
import { enqueueSlackCommand } from "../modules/slack/slack-commands.service";

const slackCommandBodySchema = z.object({
  team_id: z.string().min(1),
  team_domain: z.string().optional(),
  channel_id: z.string().min(1),
  channel_name: z.string().optional(),
  user_id: z.string().min(1),
  user_name: z.string().optional(),
  command: z.string().min(1),
  text: z.string().optional().default(""),
  response_url: z.string().url().optional(),
  trigger_id: z.string().optional()
});

export async function slackCommandsRoutes(app: FastifyInstance) {
  app.post("/slack/commands", { config: { rawBody: true } }, async (request, reply) => {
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

    const body = slackCommandBodySchema.parse(request.body);

    await enqueueSlackCommand(body);

    return reply.code(200).send({
      response_type: "ephemeral",
      text: `Got it. Processing ${body.command}...`
    });
  });
}