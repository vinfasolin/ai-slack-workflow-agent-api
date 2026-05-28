import { env } from "./env";

export const databaseConfig = {
  url: env.DATABASE_URL,
  enabled: Boolean(env.DATABASE_URL)
};