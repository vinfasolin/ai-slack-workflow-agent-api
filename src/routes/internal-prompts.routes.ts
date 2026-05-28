import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../config/env";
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
import { requireInternalToken } from "../shared/security/internal-token.guard";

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

const updatePromptBodySchema = z.object({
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

export async function internalPromptsRoutes(app: FastifyInstance) {
  app.get(
    "/api/internal/prompts/:workspaceId",
    { preHandler: requireInternalToken },
    async (request) => {
      const params = workspaceParamsSchema.parse(request.params);
      const query = listPromptsQuerySchema.parse(request.query);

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

      return {
        ok: true,
        prompts,
        total: prompts.length
      };
    }
  );

  app.get(
    "/api/internal/prompts/:workspaceId/active",
    { preHandler: requireInternalToken },
    async (request) => {
      const params = workspaceParamsSchema.parse(request.params);
      const query = listActivePromptsQuerySchema.parse(request.query);

      const prompts = await listActiveWorkspacePrompts({
        workspaceId: params.workspaceId,
        agentConfigId: query.agentConfigId,
        promptType: query.promptType,
        scope: query.scope,
        language: query.language,
        limit: query.limit
      });

      return {
        ok: true,
        prompts,
        total: prompts.length
      };
    }
  );

  app.get(
    "/api/internal/prompts/:workspaceId/by-key/:key",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = promptKeyParamsSchema.parse(request.params);

      const prompt = await getWorkspacePromptByKey({
        workspaceId: params.workspaceId,
        key: params.key
      });

      if (!prompt) {
        return reply.code(404).send({
          ok: false,
          error: "Workspace prompt not found.",
          code: "WORKSPACE_PROMPT_NOT_FOUND"
        });
      }

      return {
        ok: true,
        prompt
      };
    }
  );

  app.get(
    "/api/internal/prompts/:workspaceId/:promptId",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = promptParamsSchema.parse(request.params);

      const prompt = await getWorkspacePromptById({
        workspaceId: params.workspaceId,
        promptId: params.promptId
      });

      if (!prompt) {
        return reply.code(404).send({
          ok: false,
          error: "Workspace prompt not found.",
          code: "WORKSPACE_PROMPT_NOT_FOUND"
        });
      }

      return {
        ok: true,
        prompt
      };
    }
  );

  app.post(
    "/api/internal/prompts/:workspaceId",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = workspaceParamsSchema.parse(request.params);
      const body = createPromptBodySchema.parse(request.body);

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
    }
  );

  app.put(
    "/api/internal/prompts/:workspaceId",
    { preHandler: requireInternalToken },
    async (request) => {
      const params = workspaceParamsSchema.parse(request.params);
      const body = createPromptBodySchema.parse(request.body);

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

      return {
        ok: true,
        ...result
      };
    }
  );

  app.patch(
    "/api/internal/prompts/:workspaceId/:promptId",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = promptParamsSchema.parse(request.params);
      const body = updatePromptBodySchema.parse(request.body);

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
          error: "Workspace prompt not found.",
          code: "WORKSPACE_PROMPT_NOT_FOUND"
        });
      }

      return {
        ok: true,
        ...result
      };
    }
  );

  app.post(
    "/api/internal/prompts/:workspaceId/:promptId/index",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = promptParamsSchema.parse(request.params);
      const body = indexPromptBodySchema.parse(request.body ?? {});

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
    }
  );

  app.post(
    "/api/internal/prompts/:workspaceId/:promptId/reindex",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = promptParamsSchema.parse(request.params);
      const body = indexPromptBodySchema.parse(request.body ?? {});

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
    }
  );

  app.delete(
    "/api/internal/prompts/:workspaceId/:promptId/embeddings",
    { preHandler: requireInternalToken },
    async (request) => {
      const params = promptParamsSchema.parse(request.params);

      const deletedCount = await removeWorkspacePromptEmbeddings({
        workspaceId: params.workspaceId,
        promptId: params.promptId
      });

      return {
        ok: true,
        deletedCount
      };
    }
  );

  app.post(
    "/api/internal/prompts/:workspaceId/:promptId/default",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = promptParamsSchema.parse(request.params);
      const body = setDefaultBodySchema.parse(request.body ?? {});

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
          error: "Workspace prompt not found.",
          code: "WORKSPACE_PROMPT_NOT_FOUND"
        });
      }

      return {
        ok: true,
        prompt
      };
    }
  );

  app.post(
    "/api/internal/prompts/:workspaceId/:promptId/deactivate",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = promptParamsSchema.parse(request.params);

      const prompt = await deactivateWorkspacePrompt({
        workspaceId: params.workspaceId,
        promptId: params.promptId
      });

      if (!prompt) {
        return reply.code(404).send({
          ok: false,
          error: "Workspace prompt not found.",
          code: "WORKSPACE_PROMPT_NOT_FOUND"
        });
      }

      return {
        ok: true,
        prompt
      };
    }
  );

  app.delete(
    "/api/internal/prompts/:workspaceId/:promptId",
    { preHandler: requireInternalToken },
    async (request, reply) => {
      const params = promptParamsSchema.parse(request.params);

      const deleted = await deleteWorkspacePrompt({
        workspaceId: params.workspaceId,
        promptId: params.promptId
      });

      if (!deleted) {
        return reply.code(404).send({
          ok: false,
          error: "Workspace prompt not found.",
          code: "WORKSPACE_PROMPT_NOT_FOUND"
        });
      }

      return {
        ok: true,
        deleted
      };
    }
  );

  app.post(
    "/api/internal/prompts/:workspaceId/search",
    { preHandler: requireInternalToken },
    async (request) => {
      const params = workspaceParamsSchema.parse(request.params);
      const body = searchPromptsBodySchema.parse(request.body);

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

      return {
        ok: true,
        matches,
        total: matches.length
      };
    }
  );

  app.post(
    "/api/internal/prompts/:workspaceId/context",
    { preHandler: requireInternalToken },
    async (request) => {
      const params = workspaceParamsSchema.parse(request.params);
      const body = contextBodySchema.parse(request.body);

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

      return {
        ok: true,
        ...result,
        total: result.matches.length
      };
    }
  );
}