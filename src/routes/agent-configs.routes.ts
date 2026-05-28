import "@fastify/jwt";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  activateAgentConfig,
  createAgentConfig,
  deactivateAgentConfig,
  deleteAgentConfig,
  findAgentConfigById,
  findDefaultAgentConfig,
  listAgentConfigs,
  setDefaultAgentConfig,
  updateAgentConfig
} from "../db/repositories/agent-configs.repository";
import { findWorkspaceMemberByWorkspaceAndUser } from "../db/repositories/workspace-members.repository";
import { getAuthenticatedUser, type AuthAccessTokenPayload } from "../modules/auth/auth.service";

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

const workspaceParamsSchema = z.object({
  workspaceId: z.string().uuid()
});

const agentConfigParamsSchema = z.object({
  workspaceId: z.string().uuid(),
  agentConfigId: z.string().uuid()
});

const listAgentConfigsQuerySchema = z.object({
  isActive: booleanFromQuery,
  isDefault: booleanFromQuery,
  search: z.string().trim().min(1).max(255).optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
  offset: z.coerce.number().int().min(0).optional()
});

const createAgentConfigBodySchema = z.object({
  key: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(5000).nullable().optional(),

  defaultLanguage: z.string().trim().min(2).max(32).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  responseStyle: z.string().trim().min(1).max(64).optional(),
  systemInstructions: z.string().trim().max(50000).nullable().optional(),

  defaultTextModel: z.string().trim().min(1).max(128).nullable().optional(),
  defaultVisionModel: z.string().trim().min(1).max(128).nullable().optional(),
  defaultImageModel: z.string().trim().min(1).max(128).nullable().optional(),
  defaultTranscriptionModel: z.string().trim().min(1).max(128).nullable().optional(),
  defaultTtsModel: z.string().trim().min(1).max(128).nullable().optional(),
  defaultTtsVoice: z.string().trim().min(1).max(64).nullable().optional(),
  defaultEmbeddingModel: z.string().trim().min(1).max(128).optional(),
  defaultEmbeddingDimensions: z.coerce.number().int().positive().optional(),

  allowImageGeneration: z.boolean().optional(),
  allowImageAnalysis: z.boolean().optional(),
  allowAudioTranscription: z.boolean().optional(),
  allowAudioGeneration: z.boolean().optional(),
  allowSemanticPromptSearch: z.boolean().optional(),

  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),

  metadataJson: z.unknown().nullable().optional()
});

const updateAgentConfigBodySchema = z
  .object({
    key: z.string().trim().min(1).max(128).optional(),
    name: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(5000).nullable().optional(),

    defaultLanguage: z.string().trim().min(2).max(32).optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
    responseStyle: z.string().trim().min(1).max(64).optional(),
    systemInstructions: z.string().trim().max(50000).nullable().optional(),

    defaultTextModel: z.string().trim().min(1).max(128).nullable().optional(),
    defaultVisionModel: z.string().trim().min(1).max(128).nullable().optional(),
    defaultImageModel: z.string().trim().min(1).max(128).nullable().optional(),
    defaultTranscriptionModel: z.string().trim().min(1).max(128).nullable().optional(),
    defaultTtsModel: z.string().trim().min(1).max(128).nullable().optional(),
    defaultTtsVoice: z.string().trim().min(1).max(64).nullable().optional(),
    defaultEmbeddingModel: z.string().trim().min(1).max(128).optional(),
    defaultEmbeddingDimensions: z.coerce.number().int().positive().optional(),

    allowImageGeneration: z.boolean().optional(),
    allowImageAnalysis: z.boolean().optional(),
    allowAudioTranscription: z.boolean().optional(),
    allowAudioGeneration: z.boolean().optional(),
    allowSemanticPromptSearch: z.boolean().optional(),

    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),

    metadataJson: z.unknown().nullable().optional()
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided."
  });

type JwtFastifyRequest = FastifyRequest & {
  jwtVerify: () => Promise<unknown>;
};

class AgentConfigRouteError extends Error {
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

    this.name = "AgentConfigRouteError";
    this.code = input.code;
    this.statusCode = input.statusCode;
    this.field = input.field;
  }
}

export async function agentConfigsRoutes(app: FastifyInstance) {
  app.get("/api/workspaces/:workspaceId/agent-configs", async (request, reply) => {
    try {
      const params = workspaceParamsSchema.parse(request.params);
      const query = listAgentConfigsQuerySchema.parse(request.query);

      await requireWorkspaceAccess(request, params.workspaceId);

      const agentConfigs = await listAgentConfigs({
        workspaceId: params.workspaceId,
        isActive: query.isActive,
        isDefault: query.isDefault,
        search: query.search,
        limit: query.limit,
        offset: query.offset
      });

      return reply.code(200).send({
        ok: true,
        agentConfigs,
        total: agentConfigs.length
      });
    } catch (error) {
      return handleAgentConfigRouteError(error, reply);
    }
  });

  app.get("/api/workspaces/:workspaceId/agent-configs/default", async (request, reply) => {
    try {
      const params = workspaceParamsSchema.parse(request.params);

      await requireWorkspaceAccess(request, params.workspaceId);

      const agentConfig = await findDefaultAgentConfig({
        workspaceId: params.workspaceId,
        activeOnly: true
      });

      if (!agentConfig) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "AGENT_CONFIG_NOT_FOUND",
            message: "Default agent config not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        agentConfig
      });
    } catch (error) {
      return handleAgentConfigRouteError(error, reply);
    }
  });

  app.get("/api/workspaces/:workspaceId/agent-configs/:agentConfigId", async (request, reply) => {
    try {
      const params = agentConfigParamsSchema.parse(request.params);

      await requireWorkspaceAccess(request, params.workspaceId);

      const agentConfig = await findAgentConfigById({
        workspaceId: params.workspaceId,
        agentConfigId: params.agentConfigId
      });

      if (!agentConfig) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "AGENT_CONFIG_NOT_FOUND",
            message: "Agent config not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        agentConfig
      });
    } catch (error) {
      return handleAgentConfigRouteError(error, reply);
    }
  });

  app.post("/api/workspaces/:workspaceId/agent-configs", async (request, reply) => {
    try {
      const params = workspaceParamsSchema.parse(request.params);
      const body = createAgentConfigBodySchema.parse(request.body);

      await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

      const agentConfig = await createAgentConfig({
        workspaceId: params.workspaceId,
        key: body.key,
        name: body.name,
        description: body.description,
        defaultLanguage: body.defaultLanguage,
        timezone: body.timezone,
        responseStyle: body.responseStyle,
        systemInstructions: body.systemInstructions,
        defaultTextModel: body.defaultTextModel,
        defaultVisionModel: body.defaultVisionModel,
        defaultImageModel: body.defaultImageModel,
        defaultTranscriptionModel: body.defaultTranscriptionModel,
        defaultTtsModel: body.defaultTtsModel,
        defaultTtsVoice: body.defaultTtsVoice,
        defaultEmbeddingModel: body.defaultEmbeddingModel,
        defaultEmbeddingDimensions: body.defaultEmbeddingDimensions,
        allowImageGeneration: body.allowImageGeneration,
        allowImageAnalysis: body.allowImageAnalysis,
        allowAudioTranscription: body.allowAudioTranscription,
        allowAudioGeneration: body.allowAudioGeneration,
        allowSemanticPromptSearch: body.allowSemanticPromptSearch,
        isDefault: body.isDefault,
        isActive: body.isActive,
        metadataJson: body.metadataJson
      });

      return reply.code(201).send({
        ok: true,
        agentConfig
      });
    } catch (error) {
      return handleAgentConfigRouteError(error, reply);
    }
  });

  app.patch(
    "/api/workspaces/:workspaceId/agent-configs/:agentConfigId",
    async (request, reply) => {
      try {
        const params = agentConfigParamsSchema.parse(request.params);
        const body = updateAgentConfigBodySchema.parse(request.body);

        await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

        const agentConfig = await updateAgentConfig({
          workspaceId: params.workspaceId,
          agentConfigId: params.agentConfigId,
          data: {
            key: body.key,
            name: body.name,
            description: body.description,
            defaultLanguage: body.defaultLanguage,
            timezone: body.timezone,
            responseStyle: body.responseStyle,
            systemInstructions: body.systemInstructions,
            defaultTextModel: body.defaultTextModel,
            defaultVisionModel: body.defaultVisionModel,
            defaultImageModel: body.defaultImageModel,
            defaultTranscriptionModel: body.defaultTranscriptionModel,
            defaultTtsModel: body.defaultTtsModel,
            defaultTtsVoice: body.defaultTtsVoice,
            defaultEmbeddingModel: body.defaultEmbeddingModel,
            defaultEmbeddingDimensions: body.defaultEmbeddingDimensions,
            allowImageGeneration: body.allowImageGeneration,
            allowImageAnalysis: body.allowImageAnalysis,
            allowAudioTranscription: body.allowAudioTranscription,
            allowAudioGeneration: body.allowAudioGeneration,
            allowSemanticPromptSearch: body.allowSemanticPromptSearch,
            isDefault: body.isDefault,
            isActive: body.isActive,
            metadataJson: body.metadataJson
          }
        });

        if (!agentConfig) {
          return reply.code(404).send({
            ok: false,
            error: {
              code: "AGENT_CONFIG_NOT_FOUND",
              message: "Agent config not found."
            }
          });
        }

        return reply.code(200).send({
          ok: true,
          agentConfig
        });
      } catch (error) {
        return handleAgentConfigRouteError(error, reply);
      }
    }
  );

  app.post(
    "/api/workspaces/:workspaceId/agent-configs/:agentConfigId/default",
    async (request, reply) => {
      try {
        const params = agentConfigParamsSchema.parse(request.params);

        await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

        const agentConfig = await setDefaultAgentConfig({
          workspaceId: params.workspaceId,
          agentConfigId: params.agentConfigId
        });

        if (!agentConfig) {
          return reply.code(404).send({
            ok: false,
            error: {
              code: "AGENT_CONFIG_NOT_FOUND",
              message: "Agent config not found."
            }
          });
        }

        return reply.code(200).send({
          ok: true,
          agentConfig
        });
      } catch (error) {
        return handleAgentConfigRouteError(error, reply);
      }
    }
  );

  app.post(
    "/api/workspaces/:workspaceId/agent-configs/:agentConfigId/activate",
    async (request, reply) => {
      try {
        const params = agentConfigParamsSchema.parse(request.params);

        await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

        const agentConfig = await activateAgentConfig({
          workspaceId: params.workspaceId,
          agentConfigId: params.agentConfigId
        });

        if (!agentConfig) {
          return reply.code(404).send({
            ok: false,
            error: {
              code: "AGENT_CONFIG_NOT_FOUND",
              message: "Agent config not found."
            }
          });
        }

        return reply.code(200).send({
          ok: true,
          agentConfig
        });
      } catch (error) {
        return handleAgentConfigRouteError(error, reply);
      }
    }
  );

  app.post(
    "/api/workspaces/:workspaceId/agent-configs/:agentConfigId/deactivate",
    async (request, reply) => {
      try {
        const params = agentConfigParamsSchema.parse(request.params);

        await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

        const agentConfig = await deactivateAgentConfig({
          workspaceId: params.workspaceId,
          agentConfigId: params.agentConfigId
        });

        if (!agentConfig) {
          return reply.code(404).send({
            ok: false,
            error: {
              code: "AGENT_CONFIG_NOT_FOUND",
              message: "Agent config not found."
            }
          });
        }

        return reply.code(200).send({
          ok: true,
          agentConfig
        });
      } catch (error) {
        return handleAgentConfigRouteError(error, reply);
      }
    }
  );

  app.delete(
    "/api/workspaces/:workspaceId/agent-configs/:agentConfigId",
    async (request, reply) => {
      try {
        const params = agentConfigParamsSchema.parse(request.params);

        await requireWorkspaceAccess(request, params.workspaceId, ["owner", "admin"]);

        const deleted = await deleteAgentConfig({
          workspaceId: params.workspaceId,
          agentConfigId: params.agentConfigId
        });

        if (!deleted) {
          return reply.code(404).send({
            ok: false,
            error: {
              code: "AGENT_CONFIG_NOT_FOUND",
              message: "Agent config not found."
            }
          });
        }

        return reply.code(200).send({
          ok: true,
          deleted
        });
      } catch (error) {
        return handleAgentConfigRouteError(error, reply);
      }
    }
  );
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
    throw new AgentConfigRouteError({
      code: "WORKSPACE_ACCESS_DENIED",
      message: "You do not have access to this workspace.",
      statusCode: 403
    });
  }

  if (!allowedRoles.includes(member.role)) {
    throw new AgentConfigRouteError({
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
    throw new AgentConfigRouteError({
      code: "AUTH_UNAUTHORIZED",
      message: "Invalid or missing access token.",
      statusCode: 401
    });
  }
}

function handleAgentConfigRouteError(error: unknown, reply: FastifyReply) {
  if (error instanceof AgentConfigRouteError) {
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

  const databaseErrorCode = getDatabaseErrorCode(error);

  if (databaseErrorCode === "23505") {
    return reply.code(409).send({
      ok: false,
      error: {
        code: "AGENT_CONFIG_ALREADY_EXISTS",
        message: "An agent config with this key already exists in this workspace.",
        field: "key"
      }
    });
  }

  if (databaseErrorCode === "23503") {
    return reply.code(400).send({
      ok: false,
      error: {
        code: "WORKSPACE_NOT_FOUND",
        message: "Workspace not found or invalid workspace reference.",
        field: "workspaceId"
      }
    });
  }

  return reply.code(500).send({
    ok: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Unexpected agent config error."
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