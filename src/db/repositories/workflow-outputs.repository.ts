import { getDb } from "../client";
import { workflowOutputs } from "../schema";

export async function createWorkflowOutput(input: {
  type: string;
  content: string;
  title?: string | null;
  jobId?: string | null;
  workspaceId?: string | null;
  metadataJson?: unknown;
}) {
  const type = input.type.trim();
  const content = input.content.trim();

  if (!type) {
    throw new Error("type is required to create a workflow output.");
  }

  if (!content) {
    throw new Error("content is required to create a workflow output.");
  }

  const [output] = await getDb()
    .insert(workflowOutputs)
    .values({
      type,
      title: input.title?.trim() || null,
      content,
      jobId: input.jobId?.trim() || null,
      workspaceId: input.workspaceId?.trim() || null,
      metadataJson: input.metadataJson ?? null
    })
    .returning();

  return output;
}