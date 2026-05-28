import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { getDb } from "../client";
import {
  slackWorkspaces,
  workspaceMembers,
  type NewSlackWorkspace,
  type SlackWorkspace,
  type WorkspaceMember
} from "../schema";

export type WorkspaceWithMembership = {
  workspace: SlackWorkspace;
  membership: WorkspaceMember;
};

export type ListUserWorkspacesInput = {
  userId: string;
  search?: string;
  isActive?: boolean;
  limit?: number;
  offset?: number;
};

export type CreateWorkspaceInput = {
  ownerUserId: string;
  teamName: string;
  slackTeamId?: string;
};

export type UpdateWorkspaceInput = {
  teamName?: string | null;
  botUserId?: string | null;
  installedAt?: Date | null;
};

export async function findWorkspaceById(input: {
  workspaceId: string;
}): Promise<SlackWorkspace | null> {
  const db = getDb();

  const [workspace] = await db
    .select()
    .from(slackWorkspaces)
    .where(eq(slackWorkspaces.id, input.workspaceId))
    .limit(1);

  return workspace ?? null;
}

export async function findWorkspaceBySlackTeamId(input: {
  slackTeamId: string;
}): Promise<SlackWorkspace | null> {
  const db = getDb();

  const [workspace] = await db
    .select()
    .from(slackWorkspaces)
    .where(eq(slackWorkspaces.slackTeamId, normalizeRequiredText(input.slackTeamId, "slackTeamId")))
    .limit(1);

  return workspace ?? null;
}

export async function findUserWorkspaceById(input: {
  userId: string;
  workspaceId: string;
}): Promise<WorkspaceWithMembership | null> {
  const db = getDb();

  const [row] = await db
    .select({
      workspace: slackWorkspaces,
      membership: workspaceMembers
    })
    .from(workspaceMembers)
    .innerJoin(slackWorkspaces, eq(workspaceMembers.workspaceId, slackWorkspaces.id))
    .where(
      and(
        eq(workspaceMembers.userId, input.userId),
        eq(workspaceMembers.workspaceId, input.workspaceId)
      )
    )
    .limit(1);

  return row ?? null;
}

export async function listUserWorkspaces(
  input: ListUserWorkspacesInput
): Promise<WorkspaceWithMembership[]> {
  const db = getDb();

  const conditions: SQL[] = [eq(workspaceMembers.userId, input.userId)];

  if (typeof input.isActive === "boolean") {
    conditions.push(eq(workspaceMembers.isActive, input.isActive));
  }

  const search = input.search?.trim();

  if (search) {
    conditions.push(
      or(
        ilike(slackWorkspaces.teamName, `%${search}%`),
        ilike(slackWorkspaces.slackTeamId, `%${search}%`)
      )!
    );
  }

  return db
    .select({
      workspace: slackWorkspaces,
      membership: workspaceMembers
    })
    .from(workspaceMembers)
    .innerJoin(slackWorkspaces, eq(workspaceMembers.workspaceId, slackWorkspaces.id))
    .where(and(...conditions))
    .orderBy(
      desc(workspaceMembers.isActive),
      asc(slackWorkspaces.teamName),
      desc(slackWorkspaces.createdAt)
    )
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));
}

export async function createWorkspaceForUser(
  input: CreateWorkspaceInput
): Promise<WorkspaceWithMembership> {
  const db = getDb();
  const now = new Date();

  const workspaceValues = buildNewWorkspace(input);

  return db.transaction(async (tx) => {
    const [workspace] = await tx.insert(slackWorkspaces).values(workspaceValues).returning();

    if (!workspace) {
      throw new Error("Failed to create workspace.");
    }

    const [membership] = await tx
      .insert(workspaceMembers)
      .values({
        workspaceId: workspace.id,
        userId: input.ownerUserId,
        role: "owner",
        isActive: true
      })
      .onConflictDoUpdate({
        target: [workspaceMembers.workspaceId, workspaceMembers.userId],
        set: {
          role: "owner",
          isActive: true,
          updatedAt: now
        }
      })
      .returning();

    if (!membership) {
      throw new Error("Failed to create workspace membership.");
    }

    return {
      workspace,
      membership
    };
  });
}

export async function updateWorkspace(input: {
  workspaceId: string;
  data: UpdateWorkspaceInput;
}): Promise<SlackWorkspace | null> {
  const db = getDb();
  const values: Partial<NewSlackWorkspace> = {};

  if (input.data.teamName !== undefined) {
    values.teamName = normalizeNullableText(input.data.teamName);
  }

  if (input.data.botUserId !== undefined) {
    values.botUserId = normalizeNullableText(input.data.botUserId);
  }

  if (input.data.installedAt !== undefined) {
    values.installedAt = input.data.installedAt;
  }

  if (Object.keys(values).length === 0) {
    return findWorkspaceById({
      workspaceId: input.workspaceId
    });
  }

  values.updatedAt = new Date();

  const [workspace] = await db
    .update(slackWorkspaces)
    .set(values)
    .where(eq(slackWorkspaces.id, input.workspaceId))
    .returning();

  return workspace ?? null;
}

export async function deleteWorkspace(input: {
  workspaceId: string;
}): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(slackWorkspaces)
    .where(eq(slackWorkspaces.id, input.workspaceId))
    .returning({
      id: slackWorkspaces.id
    });

  return deleted.length > 0;
}

function buildNewWorkspace(input: CreateWorkspaceInput): NewSlackWorkspace {
  return {
    slackTeamId: normalizeSlackTeamId(input.slackTeamId, input.ownerUserId),
    teamName: normalizeRequiredText(input.teamName, "teamName"),
    installedAt: new Date()
  };
}

function normalizeSlackTeamId(value: string | undefined, ownerUserId: string): string {
  const trimmed = value?.trim();

  if (trimmed) {
    return trimmed.slice(0, 64);
  }

  return `app-${ownerUserId.slice(0, 8)}-${randomUUID().slice(0, 18)}`.slice(0, 64);
}

function normalizeRequiredText(value: string, fieldName: string): string {
  const trimmed = value.trim();

  if (!trimmed) {
    throw new Error(`${fieldName} is required.`);
  }

  return trimmed;
}

function normalizeNullableText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function normalizeLimit(value: number | undefined): number {
  if (!value) {
    return 50;
  }

  return Math.min(Math.max(value, 1), 200);
}

function normalizeOffset(value: number | undefined): number {
  if (!value) {
    return 0;
  }

  return Math.max(value, 0);
}