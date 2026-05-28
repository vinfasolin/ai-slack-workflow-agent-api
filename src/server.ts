import { env } from "./config/env";
import { buildApp } from "./app";
import { closeQueues } from "./modules/jobs/queues";
import { closeDb } from "./db/client";

async function main() {
  const app = await buildApp();

  let isShuttingDown = false;

  const shutdown = async (signal: string) => {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;

    try {
      app.log.info({ signal }, "shutting_down_api");

      await app.close();
      await closeQueues();
      await closeDb();

      app.log.info({ signal }, "api_shutdown_completed");
      process.exit(0);
    } catch (error) {
      app.log.error({ error, signal }, "api_shutdown_failed");
      process.exit(1);
    }
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ host: env.HOST, port: env.PORT });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});