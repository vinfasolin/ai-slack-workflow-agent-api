import "dotenv/config";
import { z } from "zod";

const EMBEDDING_DIMENSIONS = 1536;

const booleanFromString = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => {
    if (typeof value === "boolean") return value;

    if (typeof value === "string") {
      return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
    }

    return false;
  });

const optionalString = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;

    const trimmed = value.trim();

    return trimmed.length > 0 ? trimmed : undefined;
  },
  z.string().optional()
);

const csvUrlList = z.preprocess(
  (value) => {
    if (Array.isArray(value)) return value;

    if (typeof value !== "string") return value;

    const values = value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    return values.length > 0 ? values : undefined;
  },
  z
    .array(z.string().url())
    .default(["http://127.0.0.1:5173", "http://localhost:5173"])
);

const appBasePathSchema = z
  .string()
  .default("")
  .transform((value) => value.trim())
  .refine((value) => value === "" || value.startsWith("/"), {
    message: "APP_BASE_PATH must start with '/' when provided."
  })
  .refine((value) => value === "" || !value.endsWith("/"), {
    message: "APP_BASE_PATH must not end with '/'."
  });

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().default("127.0.0.1"),
    PORT: z.coerce.number().int().positive().default(3002),
    APP_BASE_PATH: appBasePathSchema,
    PUBLIC_BASE_URL: z.string().url().default("http://127.0.0.1:3002"),

    API_TOKEN: z.string().min(8).default("change-me-dev-token"),

    JWT_SECRET: z
      .string()
      .min(32)
      .default("change-me-local-jwt-secret-at-least-32-characters"),
    JWT_EXPIRES_IN: z.string().trim().min(1).default("15m"),
    REFRESH_TOKEN_EXPIRES_DAYS: z.coerce.number().int().positive().max(365).default(30),

    GOOGLE_CLIENT_ID: optionalString,

    WEB_APP_URL: z.string().url().default("http://127.0.0.1:5173"),
    CORS_ORIGINS: csvUrlList,

    DATABASE_URL: optionalString,
    REDIS_URL: z.string().url().default("redis://127.0.0.1:6379"),

    SLACK_BOT_TOKEN: optionalString,
    SLACK_SIGNING_SECRET: optionalString,
    SLACK_CLIENT_ID: optionalString,
    SLACK_CLIENT_SECRET: optionalString,

    OPENAI_API_KEY: optionalString,
    OPENAI_MOCK_MODE: booleanFromString.default(true),

    OPENAI_TEXT_MODEL: z.string().trim().min(1).default("gpt-5.4-mini"),
    OPENAI_VISION_MODEL: z.string().trim().min(1).default("gpt-5.4-mini"),
    OPENAI_IMAGE_MODEL: z.string().trim().min(1).default("gpt-image-2"),
    OPENAI_TRANSCRIPTION_MODEL: z.string().trim().min(1).default("gpt-4o-mini-transcribe"),
    OPENAI_TTS_MODEL: z.string().trim().min(1).default("gpt-4o-mini-tts"),
    OPENAI_TTS_VOICE: z.string().trim().min(1).default("alloy"),
    OPENAI_TTS_FORMAT: z.enum(["mp3", "opus", "aac", "flac", "wav", "pcm"]).default("mp3"),

    OPENAI_EMBEDDING_MODEL: z.string().trim().min(1).default("text-embedding-3-small"),
    OPENAI_EMBEDDING_DIMENSIONS: z.coerce
      .number()
      .int()
      .positive()
      .default(EMBEDDING_DIMENSIONS),

    AI_DEFAULT_LANGUAGE: z.string().trim().min(2).default("en-US"),
    AI_MAX_TEXT_INPUT_CHARS: z.coerce.number().int().positive().default(12000),
    AI_MAX_CONTEXT_CHARS: z.coerce.number().int().positive().default(20000),
    AI_MAX_AUDIO_INPUT_MB: z.coerce.number().int().positive().default(25),

    AI_ALLOW_IMAGE_GENERATION: booleanFromString.default(true),
    AI_ALLOW_AUDIO_TRANSCRIPTION: booleanFromString.default(true),
    AI_ALLOW_IMAGE_ANALYSIS: booleanFromString.default(true),
    AI_ALLOW_AUDIO_GENERATION: booleanFromString.default(true),
    AI_ALLOW_SEMANTIC_PROMPT_SEARCH: booleanFromString.default(true),

    VECTOR_INDEX_STORAGE_MODE: z.enum(["pgvector", "jsonl", "hybrid"]).default("pgvector"),
    VECTOR_INDEX_VERSION: z.string().trim().min(1).default("v1-pgvector-prompts"),
    VECTOR_SEARCH_TOP_K: z.coerce.number().int().positive().max(20).default(5),
    VECTOR_SEARCH_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.62),
    VECTOR_JSON_EXPORT_DIR: z.string().trim().min(1).default("storage/vector-indexes"),

    GENERATED_FILES_DIR: z.string().trim().min(1).default("storage/generated"),

    ENCRYPTION_KEY: z.string().min(32).default("change-me-dev-encryption-key-at-least-32-chars"),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info")
  })
  .superRefine((value, ctx) => {
    if (!value.OPENAI_MOCK_MODE && !value.OPENAI_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["OPENAI_API_KEY"],
        message: "OPENAI_API_KEY is required when OPENAI_MOCK_MODE is disabled."
      });
    }

    if (value.OPENAI_EMBEDDING_MODEL === "text-embedding-3-small") {
      if (value.OPENAI_EMBEDDING_DIMENSIONS !== EMBEDDING_DIMENSIONS) {
        ctx.addIssue({
          code: "custom",
          path: ["OPENAI_EMBEDDING_DIMENSIONS"],
          message: `OPENAI_EMBEDDING_DIMENSIONS must be ${EMBEDDING_DIMENSIONS} when using text-embedding-3-small with the current vector schema.`
        });
      }
    }

    if (value.AI_ALLOW_SEMANTIC_PROMPT_SEARCH && value.VECTOR_INDEX_STORAGE_MODE === "pgvector") {
      if (value.OPENAI_EMBEDDING_DIMENSIONS !== EMBEDDING_DIMENSIONS) {
        ctx.addIssue({
          code: "custom",
          path: ["OPENAI_EMBEDDING_DIMENSIONS"],
          message: `The pgvector schema is configured for ${EMBEDDING_DIMENSIONS} dimensions.`
        });
      }
    }

    if (value.NODE_ENV === "production") {
      if (value.API_TOKEN === "change-me-dev-token") {
        ctx.addIssue({
          code: "custom",
          path: ["API_TOKEN"],
          message: "API_TOKEN must be changed in production."
        });
      }

      if (value.JWT_SECRET === "change-me-local-jwt-secret-at-least-32-characters") {
        ctx.addIssue({
          code: "custom",
          path: ["JWT_SECRET"],
          message: "JWT_SECRET must be changed in production."
        });
      }

      if (!value.GOOGLE_CLIENT_ID) {
        ctx.addIssue({
          code: "custom",
          path: ["GOOGLE_CLIENT_ID"],
          message: "GOOGLE_CLIENT_ID is required in production."
        });
      }

      if (!value.DATABASE_URL) {
        ctx.addIssue({
          code: "custom",
          path: ["DATABASE_URL"],
          message: "DATABASE_URL is required in production."
        });
      }

      if (!value.SLACK_SIGNING_SECRET) {
        ctx.addIssue({
          code: "custom",
          path: ["SLACK_SIGNING_SECRET"],
          message: "SLACK_SIGNING_SECRET is required in production."
        });
      }

      if (!value.SLACK_BOT_TOKEN || value.SLACK_BOT_TOKEN === "xoxb-your-bot-token") {
        ctx.addIssue({
          code: "custom",
          path: ["SLACK_BOT_TOKEN"],
          message: "SLACK_BOT_TOKEN must be configured in production."
        });
      }

      if (value.ENCRYPTION_KEY === "change-me-dev-encryption-key-at-least-32-chars") {
        ctx.addIssue({
          code: "custom",
          path: ["ENCRYPTION_KEY"],
          message: "ENCRYPTION_KEY must be changed in production."
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type AppEnv = typeof env;