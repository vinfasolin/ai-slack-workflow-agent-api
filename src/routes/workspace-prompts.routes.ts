import "@fastify/jwt";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { env } from "../config/env";
import { findWorkspaceMemberByWorkspaceAndUser } from "../db/repositories/workspace-members.repository";
import {
  AuthServiceError,
  getAuthenticatedUser,
  type AuthAccessTokenPayload
} from "../modules/auth/auth.service";
import {
  buildWorkspacePromptContext,
  createWorkspacePrompt,
  deactivateWorkspacePrompt,
  deleteWorkspacePrompt,
  getWorkspacePromptById,
  getWorkspacePromptByKey,
  indexWorkspacePrompt,
  listActiveWorkspacePrompts,
  listWorkspacePrompts,
  reindexWorkspacePrompt,
  removeWorkspacePromptEmbeddings,
  searchRelevantWorkspacePrompts,
  setDefaultWorkspacePrompt,
  updateWorkspacePrompt,
  upsertWorkspacePrompt
} from "../modules/prompts/workspace-prompts.service";

const accessTokenPayloadSchema = z.object({
  sub: z.string().uuid(),
  userId: z.string().uuid(),
  sessionId: z.string().uuid(),
  email: z.string().email(),
  role: z.string().trim().min(1),
  type: z.literal("access")
});

const booleanFromQuery = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => {
    if (typeof value === "boolean") return value;

    if (typeof value === "string") {
      return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
    }

    return undefined;
  });

const agentConfigIdFromQuery = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value, ctx) => {
    if (value === null || value === undefined) {
      return undefined;
    }

    const trimmed = value.trim();

    if (!trimmed) {
      return undefined;
    }

    if (["global", "null", "none"].includes(trimmed.toLowerCase())) {
      return null;
    }

    const parsed = z.string().uuid().safeParse(trimmed);

    if (!parsed.success) {
      ctx.addIssue({
        code: "custom",
        message: "agentConfigId must be a valid UUID, global, null or none."
      });

      return z.NEVER;
    }

    return trimmed;
  });

const agentConfigIdBodySchema = z.string().uuid().nullable().optional();

const workspaceParamsSchema = z.object({
  workspaceId: z.string().uuid()
});

const promptParamsSchema = z.object({
  workspaceId: z.string().uuid(),
  promptId: z.string().uuid()
});

const promptKeyParamsSchema = z.object({
  workspaceId: z.string().uuid(),
  key: z.string().trim().min(1).max(128)
});

const listPromptsQuerySchema = z.object({
  agentConfigId: agentConfigIdFromQuery,
  isActive: booleanFromQuery,
  promptType: z.string().trim().min(1).max(64).optional(),
  scope: z.string().trim().min(1).max(64).optional(),
  language: z.string().trim().min(2).max(32).optional(),
  search: z.string().trim().min(1).max(255).optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
  offset: z.coerce.number().int().min(0).optional()
});

const listActivePromptsQuerySchema = z.object({
  agentConfigId: agentConfigIdFromQuery,
  promptType: z.string().trim().min(1).max(64).optional(),
  scope: z.string().trim().min(1).max(64).optional(),
  language: z.string().trim().min(2).max(32).optional(),
  limit: z.coerce.number().int().positive().max(200).optional()
});

const indexingOptionsSchema = z
  .object({
    force: z.boolean().optional(),
    includeInactive: z.boolean().optional(),
    vectorIndexId: z.string().uuid().nullable().optional(),
    maxChunkChars: z.coerce.number().int().positive().max(env.AI_MAX_CONTEXT_CHARS).optional(),
    overlapChars: z.coerce.number().int().min(0).optional(),
    metadataJson: z.unknown().optional()
  })
  .optional();

const createPromptBodySchema = z.object({
  agentConfigId: agentConfigIdBodySchema,
  key: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(5000).nullable().optional(),
  content: z.string().trim().min(1).max(env.AI_MAX_CONTEXT_CHARS),
  promptType: z.string().trim().min(1).max(64).optional(),
  scope: z.string().trim().min(1).max(64).optional(),
  language: z.string().trim().min(2).max(32).optional(),
  triggerTermsJson: z.unknown().optional(),
  metadataJson: z.unknown().optional(),
  priority: z.coerce.number().int().min(0).max(10000).optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
  contentHash: z.string().trim().min(1).max(128).optional(),
  index: z.boolean().optional(),
  indexing: indexingOptionsSchema
});

const updatePromptBodySchema = z
  .object({
    agentConfigId: agentConfigIdBodySchema,
    key: z.string().trim().min(1).max(128).optional(),
    title: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    content: z.string().trim().min(1).max(env.AI_MAX_CONTEXT_CHARS).optional(),
    promptType: z.string().trim().min(1).max(64).optional(),
    scope: z.string().trim().min(1).max(64).optional(),
    language: z.string().trim().min(2).max(32).optional(),
    triggerTermsJson: z.unknown().nullable().optional(),
    metadataJson: z.unknown().nullable().optional(),
    priority: z.coerce.number().int().min(0).max(10000).optional(),
    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),
    contentHash: z.string().trim().min(1).max(128).nullable().optional(),
    index: z.boolean().optional(),
    indexing: indexingOptionsSchema
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided."
  });

const setDefaultBodySchema = z.object({
  agentConfigId: agentConfigIdBodySchema,
  promptType: z.string().trim().min(1).max(64).optional(),
  scope: z.string().trim().min(1).max(64).optional(),
  language: z.string().trim().min(2).max(32).optional()
});

const indexPromptBodySchema = z.object({
  force: z.boolean().optional(),
  includeInactive: z.boolean().optional(),
  vectorIndexId: z.string().uuid().nullable().optional(),
  maxChunkChars: z.coerce.number().int().positive().max(env.AI_MAX_CONTEXT_CHARS).optional(),
  overlapChars: z.coerce.number().int().min(0).optional(),
  metadataJson: z.unknown().optional()
});

const searchPromptsBodySchema = z.object({
  agentConfigId: agentConfigIdBodySchema,
  query: z.string().trim().min(1).max(env.AI_MAX_TEXT_INPUT_CHARS),
  promptType: z.string().trim().min(1).max(64).optional(),
  scope: z.string().trim().min(1).max(64).optional(),
  language: z.string().trim().min(2).max(32).optional(),
  activeOnly: z.boolean().optional(),
  limit: z.coerce.number().int().positive().max(20).optional(),
  minScore: z.coerce.number().min(0).max(1).optional()
});

const contextBodySchema = searchPromptsBodySchema.extend({
  maxContextChars: z.coerce.number().int().positive().max(env.AI_MAX_CONTEXT_CHARS).optional()
});

type JwtFastifyRequest = FastifyRequest & {
  jwtVerify: () => Promise<unknown>;
};

class WorkspacePromptRouteError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly field?: string;

  public constructor(input: {
    code: string;
    message: string;
    statusCode: number;
    field?: string;
  }) {
    super(input.message);

    this.name = "WorkspacePromptRouteError";
    this.code = input.code;
    this.statusCode = input.statusCode;
    this.field = input.field;
  }
}

export async function workspacePromptsRoutes(app: FastifyInstance) {
  app.get("/api/workspaces/:workspaceId/prompts", async (request, reply) => {
    try {
      const params = workspaceParamsSchema.parse(request.params);
      const query = listPromptsQuerySchema.parse(request.query);

      await requireWorkspaceAccess(request, params.workspaceId);

      const prompts = await listWorkspacePrompts({
        workspaceId: params.workspaceId,
        agentConfigId: query.agentConfigId,
        isActive: query.isActive,
        promptType: query.promptType,
        scope: query.scope,
        language: query.language,
        search: query.search,
        limit: query.limit,
        offset: query.offset
      });

      return reply.code(200).send({
        ok: true,
        prompts,
        total: prompts.length
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.get("/api/workspaces/:workspaceId/prompts/active", async (request, reply) => {
    try {
      const params = workspaceParamsSchema.parse(request.params);
      const query = listActivePromptsQuerySchema.parse(request.query);

      await requireWorkspaceAccess(request, params.workspaceId);

      const prompts = await listActiveWorkspacePrompts({
        workspaceId: params.workspaceId,
        agentConfigId: query.agentConfigId,
        promptType: query.promptType,
        scope: query.scope,
        language: query.language,
        limit: query.limit
      });

      return reply.code(200).send({
        ok: true,
        prompts,
        total: prompts.length
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.get("/api/workspaces/:workspaceId/prompts/by-key/:key", async (request, reply) => {
    try {
      const params = promptKeyParamsSchema.parse(request.params);

      await requireWorkspaceAccess(request, params.workspaceId);

      const prompt = await getWorkspacePromptByKey({
        workspaceId: params.workspaceId,
        key: params.key
      });

      if (!prompt) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "WORKSPACE_PROMPT_NOT_FOUND",
            message: "Workspace prompt not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        prompt
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.get("/api/workspaces/:workspaceId/prompts/:promptId", async (request, reply) => {
    try {
      const params = promptParamsSchema.parse(request.params);

      await requireWorkspaceAccess(request, params.workspaceId);

      const prompt = await getWorkspacePromptById({
        workspaceId: params.workspaceId,
        promptId: params.promptId
      });

      if (!prompt) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "WORKSPACE_PROMPT_NOT_FOUND",
            message: "Workspace prompt not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        prompt
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.post("/api/workspaces/:workspaceId/prompts", async (request, reply) => {
    try {
      const params = workspaceParamsSchema.parse(request.params);
      const body = createPromptBodySchema.parse(request.body);

      await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

      const result = await createWorkspacePrompt({
        workspaceId: params.workspaceId,
        agentConfigId: body.agentConfigId,
        key: body.key,
        title: body.title,
        description: body.description,
        content: body.content,
        promptType: body.promptType,
        scope: body.scope,
        language: body.language,
        triggerTermsJson: body.triggerTermsJson,
        metadataJson: body.metadataJson,
        priority: body.priority,
        isDefault: body.isDefault,
        isActive: body.isActive,
        contentHash: body.contentHash,
        index: body.index,
        indexing: body.indexing
      });

      return reply.code(201).send({
        ok: true,
        ...result
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.put("/api/workspaces/:workspaceId/prompts", async (request, reply) => {
    try {
      const params = workspaceParamsSchema.parse(request.params);
      const body = createPromptBodySchema.parse(request.body);

      await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

      const result = await upsertWorkspacePrompt({
        workspaceId: params.workspaceId,
        agentConfigId: body.agentConfigId,
        key: body.key,
        title: body.title,
        description: body.description,
        content: body.content,
        promptType: body.promptType,
        scope: body.scope,
        language: body.language,
        triggerTermsJson: body.triggerTermsJson,
        metadataJson: body.metadataJson,
        priority: body.priority,
        isDefault: body.isDefault,
        isActive: body.isActive,
        contentHash: body.contentHash,
        index: body.index,
        indexing: body.indexing
      });

      return reply.code(200).send({
        ok: true,
        ...result
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.patch("/api/workspaces/:workspaceId/prompts/:promptId", async (request, reply) => {
    try {
      const params = promptParamsSchema.parse(request.params);
      const body = updatePromptBodySchema.parse(request.body);

      await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

      const result = await updateWorkspacePrompt({
        workspaceId: params.workspaceId,
        promptId: params.promptId,
        data: {
          agentConfigId: body.agentConfigId,
          key: body.key,
          title: body.title,
          description: body.description,
          content: body.content,
          promptType: body.promptType,
          scope: body.scope,
          language: body.language,
          triggerTermsJson: body.triggerTermsJson,
          metadataJson: body.metadataJson,
          priority: body.priority,
          isDefault: body.isDefault,
          isActive: body.isActive,
          contentHash: body.contentHash
        },
        index: body.index,
        indexing: body.indexing
      });

      if (!result) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "WORKSPACE_PROMPT_NOT_FOUND",
            message: "Workspace prompt not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        ...result
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.post("/api/workspaces/:workspaceId/prompts/:promptId/index", async (request, reply) => {
    try {
      const params = promptParamsSchema.parse(request.params);
      const body = indexPromptBodySchema.parse(request.body ?? {});

      await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

      const result = await indexWorkspacePrompt({
        workspaceId: params.workspaceId,
        promptId: params.promptId,
        force: body.force,
        includeInactive: body.includeInactive,
        vectorIndexId: body.vectorIndexId,
        maxChunkChars: body.maxChunkChars,
        overlapChars: body.overlapChars,
        metadataJson: body.metadataJson
      });

      return reply.code(202).send({
        ok: true,
        ...result
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.post("/api/workspaces/:workspaceId/prompts/:promptId/reindex", async (request, reply) => {
    try {
      const params = promptParamsSchema.parse(request.params);
      const body = indexPromptBodySchema.parse(request.body ?? {});

      await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

      const result = await reindexWorkspacePrompt({
        workspaceId: params.workspaceId,
        promptId: params.promptId,
        indexing: {
          force: true,
          includeInactive: body.includeInactive,
          vectorIndexId: body.vectorIndexId,
          maxChunkChars: body.maxChunkChars,
          overlapChars: body.overlapChars,
          metadataJson: body.metadataJson
        }
      });

      return reply.code(202).send({
        ok: true,
        ...result
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.delete(
    "/api/workspaces/:workspaceId/prompts/:promptId/embeddings",
    async (request, reply) => {
      try {
        const params = promptParamsSchema.parse(request.params);

        await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

        const deletedCount = await removeWorkspacePromptEmbeddings({
          workspaceId: params.workspaceId,
          promptId: params.promptId
        });

        return reply.code(200).send({
          ok: true,
          deletedCount
        });
      } catch (error) {
        return handleWorkspacePromptRouteError(error, reply);
      }
    }
  );

  app.post("/api/workspaces/:workspaceId/prompts/:promptId/default", async (request, reply) => {
    try {
      const params = promptParamsSchema.parse(request.params);
      const body = setDefaultBodySchema.parse(request.body ?? {});

      await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

      const prompt = await setDefaultWorkspacePrompt({
        workspaceId: params.workspaceId,
        promptId: params.promptId,
        agentConfigId: body.agentConfigId,
        promptType: body.promptType,
        scope: body.scope,
        language: body.language
      });

      if (!prompt) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "WORKSPACE_PROMPT_NOT_FOUND",
            message: "Workspace prompt not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        prompt
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.post(
    "/api/workspaces/:workspaceId/prompts/:promptId/deactivate",
    async (request, reply) => {
      try {
        const params = promptParamsSchema.parse(request.params);

        await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

        const prompt = await deactivateWorkspacePrompt({
          workspaceId: params.workspaceId,
          promptId: params.promptId
        });

        if (!prompt) {
          return reply.code(404).send({
            ok: false,
            error: {
              code: "WORKSPACE_PROMPT_NOT_FOUND",
              message: "Workspace prompt not found."
            }
          });
        }

        return reply.code(200).send({
          ok: true,
          prompt
        });
      } catch (error) {
        return handleWorkspacePromptRouteError(error, reply);
      }
    }
  );

  app.delete("/api/workspaces/:workspaceId/prompts/:promptId", async (request, reply) => {
    try {
      const params = promptParamsSchema.parse(request.params);

      await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

      const deleted = await deleteWorkspacePrompt({
        workspaceId: params.workspaceId,
        promptId: params.promptId
      });

      if (!deleted) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "WORKSPACE_PROMPT_NOT_FOUND",
            message: "Workspace prompt not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        deleted
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.post("/api/workspaces/:workspaceId/prompts/search", async (request, reply) => {
    try {
      const params = workspaceParamsSchema.parse(request.params);
      const body = searchPromptsBodySchema.parse(request.body);

      await requireWorkspaceAccess(request, params.workspaceId);

      const matches = await searchRelevantWorkspacePrompts({
        workspaceId: params.workspaceId,
        agentConfigId: body.agentConfigId,
        query: body.query,
        promptType: body.promptType,
        scope: body.scope,
        language: body.language,
        activeOnly: body.activeOnly,
        limit: body.limit,
        minScore: body.minScore
      });

      return reply.code(200).send({
        ok: true,
        matches,
        total: matches.length
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });

  app.post("/api/workspaces/:workspaceId/prompts/context", async (request, reply) => {
    try {
      const params = workspaceParamsSchema.parse(request.params);
      const body = contextBodySchema.parse(request.body);

      await requireWorkspaceAccess(request, params.workspaceId);

      const result = await buildWorkspacePromptContext({
        workspaceId: params.workspaceId,
        agentConfigId: body.agentConfigId,
        query: body.query,
        promptType: body.promptType,
        scope: body.scope,
        language: body.language,
        activeOnly: body.activeOnly,
        limit: body.limit,
        minScore: body.minScore,
        maxContextChars: body.maxContextChars
      });

      return reply.code(200).send({
        ok: true,
        ...result,
        total: result.matches.length
      });
    } catch (error) {
      return handleWorkspacePromptRouteError(error, reply);
    }
  });
}

async function requireWorkspaceAccess(
  request: FastifyRequest,
  workspaceId: string,
  allowedRoles: string[] = ["owner", "admin", "member"]
) {
  const payload = await getAccessTokenPayload(request);

  await getAuthenticatedUser({
    userId: payload.userId
  });

  const member = await findWorkspaceMemberByWorkspaceAndUser({
    workspaceId,
    userId: payload.userId
  });

  if (!member || !member.isActive) {
    throw new WorkspacePromptRouteError({
      code: "WORKSPACE_ACCESS_DENIED",
      message: "You do not have access to this workspace.",
      statusCode: 403
    });
  }

  if (!allowedRoles.includes(member.role)) {
    throw new WorkspacePromptRouteError({
      code: "WORKSPACE_PERMISSION_DENIED",
      message: "You do not have permission to perform this action.",
      statusCode: 403
    });
  }

  return {
    payload,
    member
  };
}

async function getAccessTokenPayload(request: FastifyRequest): Promise<AuthAccessTokenPayload> {
  try {
    const rawPayload = await (request as JwtFastifyRequest).jwtVerify();
    const parsedPayload = accessTokenPayloadSchema.parse(rawPayload);

    return parsedPayload;
  } catch {
    throw new WorkspacePromptRouteError({
      code: "AUTH_UNAUTHORIZED",
      message: "Invalid or missing access token.",
      statusCode: 401
    });
  }
}

function handleWorkspacePromptRouteError(error: unknown, reply: FastifyReply) {
  if (error instanceof WorkspacePromptRouteError) {
    return reply.code(error.statusCode).send({
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        field: error.field
      }
    });
  }

  if (error instanceof AuthServiceError) {
    return reply.code(error.statusCode).send({
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        field: error.field
      }
    });
  }

  if (error instanceof z.ZodError) {
    return reply.code(400).send({
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid request data.",
        details: error.flatten().fieldErrors
      }
    });
  }

  if (error instanceof Error && error.message === "Workspace prompt not found.") {
    return reply.code(404).send({
      ok: false,
      error: {
        code: "WORKSPACE_PROMPT_NOT_FOUND",
        message: "Workspace prompt not found."
      }
    });
  }

  const databaseErrorCode = getDatabaseErrorCode(error);

  if (databaseErrorCode === "23505") {
    return reply.code(409).send({
      ok: false,
      error: {
        code: "WORKSPACE_PROMPT_ALREADY_EXISTS",
        message: "A prompt with this key already exists in this workspace.",
        field: "key"
      }
    });
  }

  if (databaseErrorCode === "23503") {
    return reply.code(400).send({
      ok: false,
      error: {
        code: "INVALID_WORKSPACE_PROMPT_REFERENCE",
        message: "Workspace, agent config or prompt reference is invalid."
      }
    });
  }

  return reply.code(500).send({
    ok: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Unexpected workspace prompt error."
    }
  });
}

function getDatabaseErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") {
    return null;
  }

  const maybeError = error as {
    code?: unknown;
    cause?: unknown;
  };

  if (typeof maybeError.code === "string") {
    return maybeError.code;
  }

  if (maybeError.cause && typeof maybeError.cause === "object") {
    const maybeCause = maybeError.cause as {
      code?: unknown;
    };

    if (typeof maybeCause.code === "string") {
      return maybeCause.code;
    }
  }

  return null;
}