import { and, asc, desc, eq, ilike, type SQL } from "drizzle-orm";
import { type WorkspaceMemberRole } from "../../config/auth";
import { getDb } from "../client";
import {
  appUsers,
  workspaceMembers,
  type NewWorkspaceMember,
  type WorkspaceMember
} from "../schema";

export type WorkspaceMemberData = {
  role?: WorkspaceMemberRole | string;
  isActive?: boolean;
  metadataJson?: unknown | null;
};

export type CreateWorkspaceMemberInput = WorkspaceMemberData & {
  workspaceId: string;
  userId: string;
};

export type UpdateWorkspaceMemberInput = WorkspaceMemberData;

export type ListWorkspaceMembersInput = {
  workspaceId: string;
  role?: WorkspaceMemberRole | string;
  isActive?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
};

export type ListUserWorkspaceMembershipsInput = {
  userId: string;
  isActive?: boolean;
  limit?: number;
  offset?: number;
};

export type WorkspaceMemberWithUser = WorkspaceMember & {
  user: {
    id: string;
    name: string;
    email: string;
    emailNormalized: string;
    avatarUrl: string | null;
    role: string;
    isActive: boolean;
    emailVerified: boolean;
  };
};

export async function findWorkspaceMemberById(input: {
  workspaceId: string;
  memberId: string;
}): Promise<WorkspaceMember | null> {
  const db = getDb();

  const [member] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, input.workspaceId),
        eq(workspaceMembers.id, input.memberId)
      )
    )
    .limit(1);

  return member ?? null;
}

export async function findWorkspaceMemberByWorkspaceAndUser(input: {
  workspaceId: string;
  userId: string;
}): Promise<WorkspaceMember | null> {
  const db = getDb();

  const [member] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, input.workspaceId),
        eq(workspaceMembers.userId, input.userId)
      )
    )
    .limit(1);

  return member ?? null;
}

export async function listWorkspaceMembers(
  input: ListWorkspaceMembersInput
): Promise<WorkspaceMember[]> {
  const db = getDb();
  const conditions: SQL[] = [eq(workspaceMembers.workspaceId, input.workspaceId)];

  if (input.role) {
    conditions.push(eq(workspaceMembers.role, normalizeRole(input.role)));
  }

  if (typeof input.isActive === "boolean") {
    conditions.push(eq(workspaceMembers.isActive, input.isActive));
  }

  return db
    .select()
    .from(workspaceMembers)
    .where(and(...conditions))
    .orderBy(desc(workspaceMembers.createdAt), asc(workspaceMembers.role))
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));
}

export async function listWorkspaceMembersWithUsers(
  input: ListWorkspaceMembersInput
): Promise<WorkspaceMemberWithUser[]> {
  const db = getDb();
  const conditions: SQL[] = [eq(workspaceMembers.workspaceId, input.workspaceId)];

  if (input.role) {
    conditions.push(eq(workspaceMembers.role, normalizeRole(input.role)));
  }

  if (typeof input.isActive === "boolean") {
    conditions.push(eq(workspaceMembers.isActive, input.isActive));
  }

  const search = input.search?.trim();

  if (search) {
    conditions.push(
      ilike(appUsers.emailNormalized, `%${search.toLowerCase()}%`)
    );
  }

  const rows = await db
    .select({
      member: workspaceMembers,
      user: {
        id: appUsers.id,
        name: appUsers.name,
        email: appUsers.email,
        emailNormalized: appUsers.emailNormalized,
        avatarUrl: appUsers.avatarUrl,
        role: appUsers.role,
        isActive: appUsers.isActive,
        emailVerified: appUsers.emailVerified
      }
    })
    .from(workspaceMembers)
    .innerJoin(appUsers, eq(workspaceMembers.userId, appUsers.id))
    .where(and(...conditions))
    .orderBy(desc(workspaceMembers.createdAt), asc(appUsers.emailNormalized))
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));

  return rows.map((row) => ({
    ...row.member,
    user: row.user
  }));
}

export async function listUserWorkspaceMemberships(
  input: ListUserWorkspaceMembershipsInput
): Promise<WorkspaceMember[]> {
  const db = getDb();
  const conditions: SQL[] = [eq(workspaceMembers.userId, input.userId)];

  if (typeof input.isActive === "boolean") {
    conditions.push(eq(workspaceMembers.isActive, input.isActive));
  }

  return db
    .select()
    .from(workspaceMembers)
    .where(and(...conditions))
    .orderBy(desc(workspaceMembers.createdAt))
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));
}

export async function createWorkspaceMember(
  input: CreateWorkspaceMemberInput
): Promise<WorkspaceMember> {
  const db = getDb();
  const values = buildNewWorkspaceMember(input);

  const [member] = await db.insert(workspaceMembers).values(values).returning();

  if (!member) {
    throw new Error("Failed to create workspace member.");
  }

  return member;
}

export async function upsertWorkspaceMember(
  input: CreateWorkspaceMemberInput
): Promise<WorkspaceMember> {
  const db = getDb();
  const values = buildNewWorkspaceMember(input);
  const now = new Date();

  const [member] = await db
    .insert(workspaceMembers)
    .values(values)
    .onConflictDoUpdate({
      target: [workspaceMembers.workspaceId, workspaceMembers.userId],
      set: {
        role: values.role,
        isActive: values.isActive,
        metadataJson: values.metadataJson,
        updatedAt: now
      }
    })
    .returning();

  if (!member) {
    throw new Error("Failed to upsert workspace member.");
  }

  return member;
}

export async function ensureWorkspaceMember(
  input: CreateWorkspaceMemberInput
): Promise<WorkspaceMember> {
  const existingMember = await findWorkspaceMemberByWorkspaceAndUser({
    workspaceId: input.workspaceId,
    userId: input.userId
  });

  if (existingMember) {
    return existingMember;
  }

  return createWorkspaceMember(input);
}

export async function updateWorkspaceMember(input: {
  workspaceId: string;
  memberId: string;
  data: UpdateWorkspaceMemberInput;
}): Promise<WorkspaceMember | null> {
  const db = getDb();
  const values = buildWorkspaceMemberPatch(input.data);

  if (Object.keys(values).length === 0) {
    return findWorkspaceMemberById({
      workspaceId: input.workspaceId,
      memberId: input.memberId
    });
  }

  values.updatedAt = new Date();

  const [member] = await db
    .update(workspaceMembers)
    .set(values)
    .where(
      and(
        eq(workspaceMembers.workspaceId, input.workspaceId),
        eq(workspaceMembers.id, input.memberId)
      )
    )
    .returning();

  return member ?? null;
}

export async function updateWorkspaceMemberByUser(input: {
  workspaceId: string;
  userId: string;
  data: UpdateWorkspaceMemberInput;
}): Promise<WorkspaceMember | null> {
  const db = getDb();
  const values = buildWorkspaceMemberPatch(input.data);

  if (Object.keys(values).length === 0) {
    return findWorkspaceMemberByWorkspaceAndUser({
      workspaceId: input.workspaceId,
      userId: input.userId
    });
  }

  values.updatedAt = new Date();

  const [member] = await db
    .update(workspaceMembers)
    .set(values)
    .where(
      and(
        eq(workspaceMembers.workspaceId, input.workspaceId),
        eq(workspaceMembers.userId, input.userId)
      )
    )
    .returning();

  return member ?? null;
}

export async function setWorkspaceMemberRole(input: {
  workspaceId: string;
  userId: string;
  role: WorkspaceMemberRole | string;
}): Promise<WorkspaceMember | null> {
  return updateWorkspaceMemberByUser({
    workspaceId: input.workspaceId,
    userId: input.userId,
    data: {
      role: input.role
    }
  });
}

export async function activateWorkspaceMember(input: {
  workspaceId: string;
  userId: string;
}): Promise<WorkspaceMember | null> {
  return updateWorkspaceMemberByUser({
    workspaceId: input.workspaceId,
    userId: input.userId,
    data: {
      isActive: true
    }
  });
}

export async function deactivateWorkspaceMember(input: {
  workspaceId: string;
  userId: string;
}): Promise<WorkspaceMember | null> {
  return updateWorkspaceMemberByUser({
    workspaceId: input.workspaceId,
    userId: input.userId,
    data: {
      isActive: false
    }
  });
}

export async function deleteWorkspaceMember(input: {
  workspaceId: string;
  memberId: string;
}): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, input.workspaceId),
        eq(workspaceMembers.id, input.memberId)
      )
    )
    .returning({ id: workspaceMembers.id });

  return deleted.length > 0;
}

export async function deleteWorkspaceMemberByUser(input: {
  workspaceId: string;
  userId: string;
}): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, input.workspaceId),
        eq(workspaceMembers.userId, input.userId)
      )
    )
    .returning({ id: workspaceMembers.id });

  return deleted.length > 0;
}

export async function deleteWorkspaceMembersByWorkspace(input: {
  workspaceId: string;
}): Promise<number> {
  const db = getDb();

  const deleted = await db
    .delete(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, input.workspaceId))
    .returning({ id: workspaceMembers.id });

  return deleted.length;
}

function buildNewWorkspaceMember(input: CreateWorkspaceMemberInput): NewWorkspaceMember {
  return {
    workspaceId: normalizeRequiredText(input.workspaceId, "workspaceId"),
    userId: normalizeRequiredText(input.userId, "userId"),
    role: normalizeRole(input.role),
    isActive: input.isActive ?? true,
    metadataJson: input.metadataJson ?? null
  };
}

function buildWorkspaceMemberPatch(input: UpdateWorkspaceMemberInput): Partial<NewWorkspaceMember> {
  const values: Partial<NewWorkspaceMember> = {};

  if (input.role !== undefined) {
    values.role = normalizeRole(input.role);
  }

  if (input.isActive !== undefined) {
    values.isActive = input.isActive;
  }

  if ("metadataJson" in input) {
    values.metadataJson = input.metadataJson ?? null;
  }

  return values;
}

function normalizeRequiredText(value: string, fieldName: string): string {
  const trimmed = value.trim();

  if (!trimmed) {
    throw new Error(`${fieldName} is required.`);
  }

  return trimmed;
}

function normalizeRole(value: WorkspaceMemberRole | string | undefined): string {
  const role = value?.trim() || "owner";

  if (!["owner", "admin", "member"].includes(role)) {
    throw new Error("role must be one of: owner, admin, member.");
  }

  return role;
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