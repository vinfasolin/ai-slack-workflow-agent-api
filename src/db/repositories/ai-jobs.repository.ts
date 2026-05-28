import { eq, sql } from "drizzle-orm";
import { getDb } from "../client";
import { aiJobs } from "../schema";

export type CreateAiJobInput = {
  type: string;
  inputJson: unknown;
  workspaceId?: string | null;
};

export async function createAiJob(input: CreateAiJobInput) {
  const type = input.type.trim();

  if (!type) {
    throw new Error("type is required to create an AI job.");
  }

  const [job] = await getDb()
    .insert(aiJobs)
    .values({
      type,
      inputJson: input.inputJson,
      workspaceId: input.workspaceId?.trim() || null
    })
    .returning();

  return job;
}

export async function markAiJobCompleted(id: string, outputJson: unknown) {
  const jobId = id.trim();

  if (!jobId) {
    throw new Error("id is required to mark an AI job as completed.");
  }

  const [job] = await getDb()
    .update(aiJobs)
    .set({
      status: "completed",
      outputJson,
      errorMessage: null,
      updatedAt: new Date()
    })
    .where(eq(aiJobs.id, jobId))
    .returning();

  return job ?? null;
}

export async function markAiJobFailed(id: string, errorMessage: string) {
  const jobId = id.trim();
  const message = errorMessage.trim() || "Unknown AI job error.";

  if (!jobId) {
    throw new Error("id is required to mark an AI job as failed.");
  }

  const [job] = await getDb()
    .update(aiJobs)
    .set({
      status: "failed",
      errorMessage: message,
      attempts: sql`${aiJobs.attempts} + 1`,
      updatedAt: new Date()
    })
    .where(eq(aiJobs.id, jobId))
    .returning();

  return job ?? null;
}