import { startWorkers } from "./modules/jobs/workers";
import { closeQueues } from "./modules/jobs/queues";
import { closeDb } from "./db/client";
import { logger } from "./shared/logger/logger";

async function main() {
  const workers = startWorkers();

  logger.info(
    { workers: workers.map((worker) => worker.name) },
    "workers_started"
  );

  let isShuttingDown = false;

  const shutdown = async (signal: string) => {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;

    try {
      logger.info({ signal }, "shutting_down_workers");

      await Promise.all(workers.map((worker) => worker.close()));
      await closeQueues();
      await closeDb();

      logger.info({ signal }, "workers_shutdown_completed");
      process.exit(0);
    } catch (error) {
      logger.error({ error, signal }, "workers_shutdown_failed");
      process.exit(1);
    }
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error) => {
  logger.error({ error }, "worker_boot_failed");
  process.exit(1);
});