import { timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { env } from "../../config/env";

function getHeaderToken(request: FastifyRequest) {
  const headerValue = request.headers["x-api-token"];

  if (Array.isArray(headerValue)) {
    return headerValue[0]?.trim() || null;
  }

  return headerValue?.trim() || null;
}

function tokensMatch(receivedToken: string | null, expectedToken: string) {
  if (!receivedToken || !expectedToken) {
    return false;
  }

  const received = Buffer.from(receivedToken);
  const expected = Buffer.from(expectedToken);

  if (received.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(received, expected);
}

export async function requireInternalToken(request: FastifyRequest, reply: FastifyReply) {
  const token = getHeaderToken(request);

  if (!tokensMatch(token, env.API_TOKEN)) {
    return reply.code(401).send({
      ok: false,
      error: "Unauthorized.",
      code: "UNAUTHORIZED"
    });
  }
}