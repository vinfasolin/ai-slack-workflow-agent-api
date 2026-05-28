import "@fastify/jwt";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  AuthServiceError,
  changeAuthenticatedUserPassword,
  getAuthenticatedUser,
  loginWithEmail,
  loginWithGoogle,
  logoutAuthSession,
  refreshAuthSession,
  registerWithEmail,
  updateAuthenticatedUserProfile,
  type AuthAccessTokenPayload,
  type SignAccessToken
} from "../modules/auth/auth.service";

const accessTokenPayloadSchema = z.object({
  sub: z.string().uuid(),
  userId: z.string().uuid(),
  sessionId: z.string().uuid(),
  email: z.string().email(),
  role: z.string().trim().min(1),
  type: z.literal("access")
});

const registerBodySchema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128)
});

const loginBodySchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128)
});

const googleLoginBodySchema = z
  .object({
    idToken: z.string().trim().min(1).optional(),
    credential: z.string().trim().min(1).optional()
  })
  .refine((value) => Boolean(value.idToken || value.credential), {
    path: ["idToken"],
    message: "idToken or credential is required."
  });

const refreshBodySchema = z.object({
  refreshToken: z.string().trim().min(1)
});

const logoutBodySchema = z.object({
  refreshToken: z.string().trim().min(1).optional()
});

const updateProfileBodySchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    email: z.string().trim().email().max(255).optional(),
    avatarUrl: z.string().trim().url().nullable().optional()
  })
  .refine(
    (value) =>
      value.name !== undefined || value.email !== undefined || value.avatarUrl !== undefined,
    {
      message: "At least one field must be provided."
    }
  );

const changePasswordBodySchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: z.string().min(8).max(128)
});

type JwtFastifyRequest = FastifyRequest & {
  jwtVerify: () => Promise<unknown>;
};

type JwtFastifyReply = FastifyReply & {
  jwtSign: (
    payload: AuthAccessTokenPayload,
    options: {
      expiresIn: string;
    }
  ) => Promise<string> | string;
};

class AuthRouteError extends Error {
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

    this.name = "AuthRouteError";
    this.code = input.code;
    this.statusCode = input.statusCode;
    this.field = input.field;
  }
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/api/auth/register", async (request, reply) => {
    try {
      const body = registerBodySchema.parse(request.body);

      const session = await registerWithEmail({
        name: body.name,
        email: body.email,
        password: body.password,
        requestMeta: getRequestMeta(request),
        signAccessToken: createAccessTokenSigner(reply)
      });

      return reply.code(201).send({
        ok: true,
        ...session
      });
    } catch (error) {
      return handleAuthRouteError(error, reply);
    }
  });

  app.post("/api/auth/login", async (request, reply) => {
    try {
      const body = loginBodySchema.parse(request.body);

      const session = await loginWithEmail({
        email: body.email,
        password: body.password,
        requestMeta: getRequestMeta(request),
        signAccessToken: createAccessTokenSigner(reply)
      });

      return reply.code(200).send({
        ok: true,
        ...session
      });
    } catch (error) {
      return handleAuthRouteError(error, reply);
    }
  });

  app.post("/api/auth/google", async (request, reply) => {
    try {
      const body = googleLoginBodySchema.parse(request.body);
      const idToken = body.idToken ?? body.credential;

      if (!idToken) {
        throw new AuthRouteError({
          code: "VALIDATION_ERROR",
          message: "idToken or credential is required.",
          statusCode: 400,
          field: "idToken"
        });
      }

      const session = await loginWithGoogle({
        idToken,
        requestMeta: getRequestMeta(request),
        signAccessToken: createAccessTokenSigner(reply)
      });

      return reply.code(200).send({
        ok: true,
        ...session
      });
    } catch (error) {
      return handleAuthRouteError(error, reply);
    }
  });

  app.post("/api/auth/refresh", async (request, reply) => {
    try {
      const body = refreshBodySchema.parse(request.body);

      const session = await refreshAuthSession({
        refreshToken: body.refreshToken,
        requestMeta: getRequestMeta(request),
        signAccessToken: createAccessTokenSigner(reply)
      });

      return reply.code(200).send({
        ok: true,
        ...session
      });
    } catch (error) {
      return handleAuthRouteError(error, reply);
    }
  });

  app.post("/api/auth/logout", async (request, reply) => {
    try {
      const body = logoutBodySchema.parse(request.body ?? {});

      if (!body.refreshToken) {
        return reply.code(200).send({
          ok: true,
          revoked: false
        });
      }

      const result = await logoutAuthSession({
        refreshToken: body.refreshToken
      });

      return reply.code(200).send({
        ok: true,
        ...result
      });
    } catch (error) {
      return handleAuthRouteError(error, reply);
    }
  });

  app.get("/api/auth/me", async (request, reply) => {
    try {
      const payload = await getAccessTokenPayload(request);

      const user = await getAuthenticatedUser({
        userId: payload.userId
      });

      return reply.code(200).send({
        ok: true,
        user
      });
    } catch (error) {
      return handleAuthRouteError(error, reply);
    }
  });

  app.patch("/api/auth/me", async (request, reply) => {
    try {
      const payload = await getAccessTokenPayload(request);
      const body = updateProfileBodySchema.parse(request.body);

      const user = await updateAuthenticatedUserProfile({
        userId: payload.userId,
        name: body.name,
        email: body.email,
        avatarUrl: body.avatarUrl
      });

      return reply.code(200).send({
        ok: true,
        user
      });
    } catch (error) {
      return handleAuthRouteError(error, reply);
    }
  });

  app.patch("/api/auth/me/password", async (request, reply) => {
    try {
      const payload = await getAccessTokenPayload(request);
      const body = changePasswordBodySchema.parse(request.body);

      const user = await changeAuthenticatedUserPassword({
        userId: payload.userId,
        currentSessionId: payload.sessionId,
        currentPassword: body.currentPassword,
        newPassword: body.newPassword
      });

      return reply.code(200).send({
        ok: true,
        user
      });
    } catch (error) {
      return handleAuthRouteError(error, reply);
    }
  });
}

function createAccessTokenSigner(reply: FastifyReply): SignAccessToken {
  return (payload, options) => {
    return (reply as JwtFastifyReply).jwtSign(payload, options);
  };
}

async function getAccessTokenPayload(request: FastifyRequest): Promise<AuthAccessTokenPayload> {
  try {
    const rawPayload = await (request as JwtFastifyRequest).jwtVerify();
    const parsedPayload = accessTokenPayloadSchema.parse(rawPayload);

    return parsedPayload;
  } catch {
    throw new AuthRouteError({
      code: "AUTH_UNAUTHORIZED",
      message: "Invalid or missing access token.",
      statusCode: 401
    });
  }
}

function getRequestMeta(request: FastifyRequest) {
  return {
    userAgent: normalizeHeaderValue(request.headers["user-agent"]),
    ipAddress: request.ip
  };
}

function normalizeHeaderValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    const firstValue = value.find((item) => item.trim().length > 0);

    return firstValue?.trim() ?? null;
  }

  if (!value) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function handleAuthRouteError(error: unknown, reply: FastifyReply) {
  if (error instanceof AuthServiceError || error instanceof AuthRouteError) {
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
        message: "Invalid request body.",
        details: error.flatten().fieldErrors
      }
    });
  }

  return reply.code(500).send({
    ok: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Unexpected authentication error."
    }
  });
}