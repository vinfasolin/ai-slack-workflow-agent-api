import type { FastifyInstance } from "fastify";
import { env } from "../config/env";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({
    ok: true,
    service: "ai-slack-workflow-agent",
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString()
  }));
}
