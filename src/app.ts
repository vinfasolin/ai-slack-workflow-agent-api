import Fastify from "fastify";
import cors from "@fastify/cors";
import formBody from "@fastify/formbody";
import fastifyJwt from "@fastify/jwt";
import rawBody from "fastify-raw-body";
import { authConfig } from "./config/auth";
import { env } from "./config/env";
import { errorHandler } from "./shared/errors/error-handler";
import { healthRoutes } from "./routes/health.routes";
import { authRoutes } from "./routes/auth.routes";
import { workspacesRoutes } from "./routes/workspaces.routes";
import { agentConfigsRoutes } from "./routes/agent-configs.routes";
import { workspacePromptsRoutes } from "./routes/workspace-prompts.routes";
import { internalRoutes } from "./routes/internal.routes";
import { internalJobsRoutes } from "./routes/internal-jobs.routes";
import { internalPromptsRoutes } from "./routes/internal-prompts.routes";
import { slackEventsRoutes } from "./routes/slack-events.routes";
import { slackCommandsRoutes } from "./routes/slack-commands.routes";
import { slackInteractionsRoutes } from "./routes/slack-interactions.routes";

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL
    },
    trustProxy: true
  });

  await app.register(rawBody, {
    field: "rawBody",
    global: false,
    encoding: "utf8",
    runFirst: true
  });

  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      callback(null, authConfig.web.corsOrigins.includes(origin));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-api-token", "X-Api-Token"]
  });

  await app.register(fastifyJwt, {
    secret: authConfig.jwt.secret
  });

  await app.register(formBody);

  app.setErrorHandler(errorHandler);

  const prefix = env.APP_BASE_PATH || undefined;

  await app.register(healthRoutes, { prefix });
  await app.register(authRoutes, { prefix });
  await app.register(workspacesRoutes, { prefix });
  await app.register(agentConfigsRoutes, { prefix });
  await app.register(workspacePromptsRoutes, { prefix });
  await app.register(internalRoutes, { prefix });
  await app.register(internalJobsRoutes, { prefix });
  await app.register(internalPromptsRoutes, { prefix });
  await app.register(slackEventsRoutes, { prefix });
  await app.register(slackCommandsRoutes, { prefix });
  await app.register(slackInteractionsRoutes, { prefix });

  return app;
}