import { and, asc, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { normalizeEmail, type AppUserRole } from "../../config/auth";
import { getDb } from "../client";
import { appUsers, type AppUser, type NewAppUser } from "../schema";

export type AppUserData = {
  name?: string;
  email?: string;
  passwordHash?: string | null;
  googleSub?: string | null;
  avatarUrl?: string | null;
  role?: AppUserRole | string;
  isActive?: boolean;
  emailVerified?: boolean;
  lastLoginAt?: Date | null;
  metadataJson?: unknown | null;
};

export type CreateAppUserInput = AppUserData & {
  name: string;
  email: string;
};

export type UpdateAppUserInput = AppUserData;

export type ListAppUsersInput = {
  search?: string;
  role?: AppUserRole | string;
  isActive?: boolean;
  emailVerified?: boolean;
  limit?: number;
  offset?: number;
};

export async function findAppUserById(input: { userId: string }): Promise<AppUser | null> {
  const db = getDb();

  const [user] = await db
    .select()
    .from(appUsers)
    .where(eq(appUsers.id, input.userId))
    .limit(1);

  return user ?? null;
}

export async function findAppUserByEmail(input: { email: string }): Promise<AppUser | null> {
  const db = getDb();
  const emailNormalized = normalizeEmail(input.email);

  const [user] = await db
    .select()
    .from(appUsers)
    .where(eq(appUsers.emailNormalized, emailNormalized))
    .limit(1);

  return user ?? null;
}

export async function findActiveAppUserByEmail(input: {
  email: string;
}): Promise<AppUser | null> {
  const db = getDb();
  const emailNormalized = normalizeEmail(input.email);

  const [user] = await db
    .select()
    .from(appUsers)
    .where(and(eq(appUsers.emailNormalized, emailNormalized), eq(appUsers.isActive, true)))
    .limit(1);

  return user ?? null;
}

export async function findAppUserByGoogleSub(input: {
  googleSub: string;
}): Promise<AppUser | null> {
  const db = getDb();
  const googleSub = normalizeRequiredText(input.googleSub, "googleSub");

  const [user] = await db
    .select()
    .from(appUsers)
    .where(eq(appUsers.googleSub, googleSub))
    .limit(1);

  return user ?? null;
}

export async function listAppUsers(input: ListAppUsersInput = {}): Promise<AppUser[]> {
  const db = getDb();
  const conditions: SQL[] = [];

  if (input.role) {
    conditions.push(eq(appUsers.role, normalizeRequiredText(input.role, "role")));
  }

  if (typeof input.isActive === "boolean") {
    conditions.push(eq(appUsers.isActive, input.isActive));
  }

  if (typeof input.emailVerified === "boolean") {
    conditions.push(eq(appUsers.emailVerified, input.emailVerified));
  }

  const search = input.search?.trim();

  if (search) {
    const normalizedSearch = normalizeEmail(search);

    conditions.push(
      or(
        ilike(appUsers.name, `%${search}%`),
        ilike(appUsers.email, `%${search}%`),
        ilike(appUsers.emailNormalized, `%${normalizedSearch}%`),
        ilike(appUsers.googleSub, `%${search}%`)
      )!
    );
  }

  const query = db
    .select()
    .from(appUsers)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(appUsers.createdAt), asc(appUsers.emailNormalized))
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));

  return query;
}

export async function createAppUser(input: CreateAppUserInput): Promise<AppUser> {
  const db = getDb();
  const values = buildNewAppUser(input);

  const [user] = await db.insert(appUsers).values(values).returning();

  if (!user) {
    throw new Error("Failed to create app user.");
  }

  return user;
}

export async function upsertAppUserByEmail(input: CreateAppUserInput): Promise<AppUser> {
  const db = getDb();
  const values = buildNewAppUser(input);
  const now = new Date();

  const [user] = await db
    .insert(appUsers)
    .values(values)
    .onConflictDoUpdate({
      target: appUsers.emailNormalized,
      set: {
        name: values.name,
        email: values.email,
        passwordHash: values.passwordHash,
        googleSub: values.googleSub,
        avatarUrl: values.avatarUrl,
        role: values.role,
        isActive: values.isActive,
        emailVerified: values.emailVerified,
        lastLoginAt: values.lastLoginAt,
        metadataJson: values.metadataJson,
        updatedAt: now
      }
    })
    .returning();

  if (!user) {
    throw new Error("Failed to upsert app user.");
  }

  return user;
}

export async function updateAppUser(input: {
  userId: string;
  data: UpdateAppUserInput;
}): Promise<AppUser | null> {
  const db = getDb();
  const values = buildAppUserPatch(input.data);

  if (Object.keys(values).length === 0) {
    return findAppUserById({ userId: input.userId });
  }

  values.updatedAt = new Date();

  const [user] = await db
    .update(appUsers)
    .set(values)
    .where(eq(appUsers.id, input.userId))
    .returning();

  return user ?? null;
}

export async function updateAppUserPassword(input: {
  userId: string;
  passwordHash: string | null;
}): Promise<AppUser | null> {
  return updateAppUser({
    userId: input.userId,
    data: {
      passwordHash: input.passwordHash
    }
  });
}

export async function attachGoogleAccountToAppUser(input: {
  userId: string;
  googleSub: string;
  avatarUrl?: string | null;
  emailVerified?: boolean;
}): Promise<AppUser | null> {
  return updateAppUser({
    userId: input.userId,
    data: {
      googleSub: input.googleSub,
      avatarUrl: input.avatarUrl,
      emailVerified: input.emailVerified ?? true
    }
  });
}

export async function markAppUserLastLogin(input: {
  userId: string;
  lastLoginAt?: Date;
}): Promise<AppUser | null> {
  return updateAppUser({
    userId: input.userId,
    data: {
      lastLoginAt: input.lastLoginAt ?? new Date()
    }
  });
}

export async function activateAppUser(input: { userId: string }): Promise<AppUser | null> {
  return updateAppUser({
    userId: input.userId,
    data: {
      isActive: true
    }
  });
}

export async function deactivateAppUser(input: { userId: string }): Promise<AppUser | null> {
  return updateAppUser({
    userId: input.userId,
    data: {
      isActive: false
    }
  });
}

export async function deleteAppUser(input: { userId: string }): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(appUsers)
    .where(eq(appUsers.id, input.userId))
    .returning({ id: appUsers.id });

  return deleted.length > 0;
}

function buildNewAppUser(input: CreateAppUserInput): NewAppUser {
  const email = normalizeRequiredEmail(input.email);
  const emailNormalized = normalizeEmail(email);

  return {
    name: normalizeRequiredText(input.name, "name"),
    email,
    emailNormalized,
    passwordHash: normalizeNullableText(input.passwordHash),
    googleSub: normalizeNullableText(input.googleSub),
    avatarUrl: normalizeNullableText(input.avatarUrl),
    role: normalizeRole(input.role),
    isActive: input.isActive ?? true,
    emailVerified: input.emailVerified ?? false,
    lastLoginAt: input.lastLoginAt ?? null,
    metadataJson: input.metadataJson ?? null
  };
}

function buildAppUserPatch(input: UpdateAppUserInput): Partial<NewAppUser> {
  const values: Partial<NewAppUser> = {};

  if (input.name !== undefined) {
    values.name = normalizeRequiredText(input.name, "name");
  }

  if (input.email !== undefined) {
    const email = normalizeRequiredEmail(input.email);

    values.email = email;
    values.emailNormalized = normalizeEmail(email);
  }

  if (input.passwordHash !== undefined) {
    values.passwordHash = normalizeNullableText(input.passwordHash);
  }

  if (input.googleSub !== undefined) {
    values.googleSub = normalizeNullableText(input.googleSub);
  }

  if (input.avatarUrl !== undefined) {
    values.avatarUrl = normalizeNullableText(input.avatarUrl);
  }

  if (input.role !== undefined) {
    values.role = normalizeRole(input.role);
  }

  if (input.isActive !== undefined) {
    values.isActive = input.isActive;
  }

  if (input.emailVerified !== undefined) {
    values.emailVerified = input.emailVerified;
  }

  if (input.lastLoginAt !== undefined) {
    values.lastLoginAt = input.lastLoginAt;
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

function normalizeRequiredEmail(value: string): string {
  const email = normalizeRequiredText(value, "email");
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(email)) {
    throw new Error("A valid email is required.");
  }

  return email;
}

function normalizeNullableText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function normalizeRole(value: AppUserRole | string | undefined): string {
  const role = value?.trim() || "user";

  if (!["owner", "admin", "user"].includes(role)) {
    throw new Error("role must be one of: owner, admin, user.");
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