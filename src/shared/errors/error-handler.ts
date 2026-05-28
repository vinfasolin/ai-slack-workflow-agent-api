import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";
import { AppError } from "./app-error";

function getStatusCode(error: FastifyError | Error) {
  const statusCode =
    "statusCode" in error && typeof error.statusCode === "number"
      ? error.statusCode
      : 500;

  if (statusCode < 400 || statusCode > 599) {
    return 500;
  }

  return statusCode;
}

function getErrorCode(error: FastifyError | Error) {
  if ("code" in error && typeof error.code === "string" && error.code.trim()) {
    return error.code;
  }

  return "UNEXPECTED_ERROR";
}

export function errorHandler(error: FastifyError | Error, request: FastifyRequest, reply: FastifyReply) {
  if (error instanceof AppError) {
    const logPayload = { err: error, statusCode: error.statusCode, code: error.code };

    if (error.statusCode >= 500) {
      request.log.error(logPayload, "request_failed");
    } else {
      request.log.warn(logPayload, "request_rejected");
    }

    return reply.code(error.statusCode).send({
      ok: false,
      error: error.message,
      code: error.code,
      details: error.details ?? null
    });
  }

  if (error instanceof ZodError) {
    request.log.warn({ err: error }, "request_validation_failed");

    return reply.code(422).send({
      ok: false,
      error: "Validation failed.",
      code: "VALIDATION_ERROR",
      details: error.flatten()
    });
  }

  const statusCode = getStatusCode(error);
  const code = getErrorCode(error);

  if (statusCode >= 500) {
    request.log.error({ err: error, statusCode, code }, "request_failed");
  } else {
    request.log.warn({ err: error, statusCode, code }, "request_rejected");
  }

  return reply.code(statusCode).send({
    ok: false,
    error: statusCode >= 500 ? "Internal server error." : error.message,
    code
  });
}