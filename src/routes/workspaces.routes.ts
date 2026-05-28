import "@fastify/jwt";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  createWorkspaceForUser,
  deleteWorkspace,
  findUserWorkspaceById,
  listUserWorkspaces,
  updateWorkspace
} from "../db/repositories/workspaces.repository";
import {
  AuthServiceError,
  getAuthenticatedUser,
  type AuthAccessTokenPayload
} from "../modules/auth/auth.service";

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

const listWorkspacesQuerySchema = z.object({
  isActive: booleanFromQuery,
  search: z.string().trim().min(1).max(255).optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
  offset: z.coerce.number().int().min(0).optional()
});

const createWorkspaceBodySchema = z.object({
  teamName: z.string().trim().min(1).max(255),
  slackTeamId: z.string().trim().min(1).max(64).optional()
});

const updateWorkspaceBodySchema = z
  .object({
    teamName: z.string().trim().min(1).max(255).nullable().optional(),
    botUserId: z.string().trim().min(1).max(128).nullable().optional(),
    installedAt: z.coerce.date().nullable().optional()
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided."
  });

type JwtFastifyRequest = FastifyRequest & {
  jwtVerify: () => Promise<unknown>;
};

class WorkspaceRouteError extends Error {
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

    this.name = "WorkspaceRouteError";
    this.code = input.code;
    this.statusCode = input.statusCode;
    this.field = input.field;
  }
}

export async function workspacesRoutes(app: FastifyInstance) {
  app.get("/api/workspaces", async (request, reply) => {
    try {
      const payload = await requireAuthenticatedUser(request);
      const query = listWorkspacesQuerySchema.parse(request.query);

      const workspaces = await listUserWorkspaces({
        userId: payload.userId,
        isActive: query.isActive,
        search: query.search,
        limit: query.limit,
        offset: query.offset
      });

      return reply.code(200).send({
        ok: true,
        workspaces,
        total: workspaces.length
      });
    } catch (error) {
      return handleWorkspaceRouteError(error, reply);
    }
  });

  app.post("/api/workspaces", async (request, reply) => {
    try {
      const payload = await requireAuthenticatedUser(request);
      const body = createWorkspaceBodySchema.parse(request.body);

      const result = await createWorkspaceForUser({
        ownerUserId: payload.userId,
        teamName: body.teamName,
        slackTeamId: body.slackTeamId
      });

      return reply.code(201).send({
        ok: true,
        ...result
      });
    } catch (error) {
      return handleWorkspaceRouteError(error, reply);
    }
  });

  app.get("/api/workspaces/:workspaceId", async (request, reply) => {
    try {
      const payload = await requireAuthenticatedUser(request);
      const params = workspaceParamsSchema.parse(request.params);

      const result = await findUserWorkspaceById({
        userId: payload.userId,
        workspaceId: params.workspaceId
      });

      if (!result || !result.membership.isActive) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "WORKSPACE_NOT_FOUND",
            message: "Workspace not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        ...result
      });
    } catch (error) {
      return handleWorkspaceRouteError(error, reply);
    }
  });

  app.patch("/api/workspaces/:workspaceId", async (request, reply) => {
    try {
      const payload = await requireAuthenticatedUser(request);
      const params = workspaceParamsSchema.parse(request.params);
      const body = updateWorkspaceBodySchema.parse(request.body);

      await requireWorkspaceRole({
        userId: payload.userId,
        workspaceId: params.workspaceId,
        allowedRoles: ["owner", "admin"]
      });

      const workspace = await updateWorkspace({
        workspaceId: params.workspaceId,
        data: {
          teamName: body.teamName,
          botUserId: body.botUserId,
          installedAt: body.installedAt
        }
      });

      if (!workspace) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "WORKSPACE_NOT_FOUND",
            message: "Workspace not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        workspace
      });
    } catch (error) {
      return handleWorkspaceRouteError(error, reply);
    }
  });

  app.delete("/api/workspaces/:workspaceId", async (request, reply) => {
    try {
      const payload = await requireAuthenticatedUser(request);
      const params = workspaceParamsSchema.parse(request.params);

      await requireWorkspaceRole({
        userId: payload.userId,
        workspaceId: params.workspaceId,
        allowedRoles: ["owner"]
      });

      const deleted = await deleteWorkspace({
        workspaceId: params.workspaceId
      });

      if (!deleted) {
        return reply.code(404).send({
          ok: false,
          error: {
            code: "WORKSPACE_NOT_FOUND",
            message: "Workspace not found."
          }
        });
      }

      return reply.code(200).send({
        ok: true,
        deleted
      });
    } catch (error) {
      return handleWorkspaceRouteError(error, reply);
    }
  });
}

async function requireAuthenticatedUser(
  request: FastifyRequest
): Promise<AuthAccessTokenPayload> {
  const payload = await getAccessTokenPayload(request);

  await getAuthenticatedUser({
    userId: payload.userId
  });

  return payload;
}

async function requireWorkspaceRole(input: {
  userId: string;
  workspaceId: string;
  allowedRoles: string[];
}) {
  const result = await findUserWorkspaceById({
    userId: input.userId,
    workspaceId: input.workspaceId
  });

  if (!result || !result.membership.isActive) {
    throw new WorkspaceRouteError({
      code: "WORKSPACE_ACCESS_DENIED",
      message: "You do not have access to this workspace.",
      statusCode: 403
    });
  }

  if (!input.allowedRoles.includes(result.membership.role)) {
    throw new WorkspaceRouteError({
      code: "WORKSPACE_PERMISSION_DENIED",
      message: "You do not have permission to perform this action.",
      statusCode: 403
    });
  }

  return result;
}

async function getAccessTokenPayload(request: FastifyRequest): Promise<AuthAccessTokenPayload> {
  try {
    const rawPayload = await (request as JwtFastifyRequest).jwtVerify();
    const parsedPayload = accessTokenPayloadSchema.parse(rawPayload);

    return parsedPayload;
  } catch {
    throw new WorkspaceRouteError({
      code: "AUTH_UNAUTHORIZED",
      message: "Invalid or missing access token.",
      statusCode: 401
    });
  }
}

function handleWorkspaceRouteError(error: unknown, reply: FastifyReply) {
  if (error instanceof WorkspaceRouteError) {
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

  const databaseErrorCode = getDatabaseErrorCode(error);

  if (databaseErrorCode === "23505") {
    return reply.code(409).send({
      ok: false,
      error: {
        code: "WORKSPACE_ALREADY_EXISTS",
        message: "A workspace with this Slack team id already exists.",
        field: "slackTeamId"
      }
    });
  }

  if (databaseErrorCode === "23503") {
    return reply.code(400).send({
      ok: false,
      error: {
        code: "INVALID_WORKSPACE_REFERENCE",
        message: "Workspace has related records or invalid references."
      }
    });
  }

  return reply.code(500).send({
    ok: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Unexpected workspace error."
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