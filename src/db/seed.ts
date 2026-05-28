import { logger } from "../shared/logger/logger";

async function main() {
  logger.info("No seed data configured yet.");
}

main().catch((error) => {
  logger.error({ err: error }, "seed_failed");
  process.exit(1);
});
