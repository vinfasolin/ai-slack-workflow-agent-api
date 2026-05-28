import { and, asc, eq, ilike, or, type SQL } from "drizzle-orm";
import { env } from "../../config/env";
import { getDb } from "../client";
import {
  userPreferences,
  type NewUserPreference,
  type UserPreference
} from "../schema";

export type UserPreferenceData = {
  preferredLanguage?: string | null;
  timezone?: string | null;
  responseStyle?: string | null;
  allowDirectMessages?: boolean;
  metadataJson?: unknown | null;
};

export type CreateUserPreferenceInput = UserPreferenceData & {
  workspaceId: string;
  slackUserId: string;
};

export type UpdateUserPreferenceInput = UserPreferenceData;

export type ListUserPreferencesInput = {
  workspaceId: string;
  search?: string;
  allowDirectMessages?: boolean;
  limit?: number;
  offset?: number;
};

export async function findUserPreferenceById(input: {
  workspaceId: string;
  preferenceId: string;
}): Promise<UserPreference | null> {
  const db = getDb();

  const [preference] = await db
    .select()
    .from(userPreferences)
    .where(
      and(
        eq(userPreferences.workspaceId, input.workspaceId),
        eq(userPreferences.id, input.preferenceId)
      )
    )
    .limit(1);

  return preference ?? null;
}

export async function findUserPreferenceBySlackUser(input: {
  workspaceId: string;
  slackUserId: string;
}): Promise<UserPreference | null> {
  const db = getDb();

  const [preference] = await db
    .select()
    .from(userPreferences)
    .where(
      and(
        eq(userPreferences.workspaceId, input.workspaceId),
        eq(userPreferences.slackUserId, normalizeRequiredText(input.slackUserId, "slackUserId"))
      )
    )
    .limit(1);

  return preference ?? null;
}

export async function listUserPreferences(
  input: ListUserPreferencesInput
): Promise<UserPreference[]> {
  const db = getDb();

  const conditions: SQL[] = [eq(userPreferences.workspaceId, input.workspaceId)];

  if (typeof input.allowDirectMessages === "boolean") {
    conditions.push(eq(userPreferences.allowDirectMessages, input.allowDirectMessages));
  }

  const search = input.search?.trim();

  if (search) {
    conditions.push(
      or(
        ilike(userPreferences.slackUserId, `%${search}%`),
        ilike(userPreferences.preferredLanguage, `%${search}%`),
        ilike(userPreferences.timezone, `%${search}%`),
        ilike(userPreferences.responseStyle, `%${search}%`)
      )!
    );
  }

  return db
    .select()
    .from(userPreferences)
    .where(and(...conditions))
    .orderBy(asc(userPreferences.slackUserId))
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));
}

export async function createUserPreference(
  input: CreateUserPreferenceInput
): Promise<UserPreference> {
  const db = getDb();
  const values = buildNewUserPreference(input);

  const [preference] = await db.insert(userPreferences).values(values).returning();

  if (!preference) {
    throw new Error("Failed to create user preference.");
  }

  return preference;
}

export async function upsertUserPreference(
  input: CreateUserPreferenceInput
): Promise<UserPreference> {
  const db = getDb();
  const values = buildNewUserPreference(input);
  const now = new Date();

  const [preference] = await db
    .insert(userPreferences)
    .values(values)
    .onConflictDoUpdate({
      target: [userPreferences.workspaceId, userPreferences.slackUserId],
      set: {
        preferredLanguage: values.preferredLanguage,
        timezone: values.timezone,
        responseStyle: values.responseStyle,
        allowDirectMessages: values.allowDirectMessages,
        metadataJson: values.metadataJson,
        updatedAt: now
      }
    })
    .returning();

  if (!preference) {
    throw new Error("Failed to upsert user preference.");
  }

  return preference;
}

export async function ensureUserPreference(input: {
  workspaceId: string;
  slackUserId: string;
  defaults?: UserPreferenceData;
}): Promise<UserPreference> {
  const existingPreference = await findUserPreferenceBySlackUser({
    workspaceId: input.workspaceId,
    slackUserId: input.slackUserId
  });

  if (existingPreference) {
    return existingPreference;
  }

  return createUserPreference({
    workspaceId: input.workspaceId,
    slackUserId: input.slackUserId,
    ...input.defaults
  });
}

export async function updateUserPreference(input: {
  workspaceId: string;
  slackUserId: string;
  data: UpdateUserPreferenceInput;
}): Promise<UserPreference | null> {
  const db = getDb();
  const values = buildUserPreferencePatch(input.data);

  if (Object.keys(values).length === 0) {
    return findUserPreferenceBySlackUser({
      workspaceId: input.workspaceId,
      slackUserId: input.slackUserId
    });
  }

  values.updatedAt = new Date();

  const [preference] = await db
    .update(userPreferences)
    .set(values)
    .where(
      and(
        eq(userPreferences.workspaceId, input.workspaceId),
        eq(userPreferences.slackUserId, normalizeRequiredText(input.slackUserId, "slackUserId"))
      )
    )
    .returning();

  return preference ?? null;
}

export async function updateUserPreferenceById(input: {
  workspaceId: string;
  preferenceId: string;
  data: UpdateUserPreferenceInput;
}): Promise<UserPreference | null> {
  const db = getDb();
  const values = buildUserPreferencePatch(input.data);

  if (Object.keys(values).length === 0) {
    return findUserPreferenceById({
      workspaceId: input.workspaceId,
      preferenceId: input.preferenceId
    });
  }

  values.updatedAt = new Date();

  const [preference] = await db
    .update(userPreferences)
    .set(values)
    .where(
      and(
        eq(userPreferences.workspaceId, input.workspaceId),
        eq(userPreferences.id, input.preferenceId)
      )
    )
    .returning();

  return preference ?? null;
}

export async function deleteUserPreference(input: {
  workspaceId: string;
  slackUserId: string;
}): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(userPreferences)
    .where(
      and(
        eq(userPreferences.workspaceId, input.workspaceId),
        eq(userPreferences.slackUserId, normalizeRequiredText(input.slackUserId, "slackUserId"))
      )
    )
    .returning({ id: userPreferences.id });

  return deleted.length > 0;
}

export async function deleteUserPreferenceById(input: {
  workspaceId: string;
  preferenceId: string;
}): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(userPreferences)
    .where(
      and(
        eq(userPreferences.workspaceId, input.workspaceId),
        eq(userPreferences.id, input.preferenceId)
      )
    )
    .returning({ id: userPreferences.id });

  return deleted.length > 0;
}

export async function deleteUserPreferencesByWorkspace(input: {
  workspaceId: string;
}): Promise<number> {
  const db = getDb();

  const deleted = await db
    .delete(userPreferences)
    .where(eq(userPreferences.workspaceId, input.workspaceId))
    .returning({ id: userPreferences.id });

  return deleted.length;
}

function buildNewUserPreference(input: CreateUserPreferenceInput): NewUserPreference {
  return {
    workspaceId: input.workspaceId,
    slackUserId: normalizeRequiredText(input.slackUserId, "slackUserId"),
    preferredLanguage:
      normalizeNullableText(input.preferredLanguage) ?? env.AI_DEFAULT_LANGUAGE,
    timezone: normalizeNullableText(input.timezone),
    responseStyle: normalizeNullableText(input.responseStyle),
    allowDirectMessages: input.allowDirectMessages ?? true,
    metadataJson: input.metadataJson ?? null
  };
}

function buildUserPreferencePatch(input: UpdateUserPreferenceInput): Partial<NewUserPreference> {
  const values: Partial<NewUserPreference> = {};

  if (input.preferredLanguage !== undefined) {
    values.preferredLanguage = normalizeNullableText(input.preferredLanguage);
  }

  if (input.timezone !== undefined) {
    values.timezone = normalizeNullableText(input.timezone);
  }

  if (input.responseStyle !== undefined) {
    values.responseStyle = normalizeNullableText(input.responseStyle);
  }

  if (input.allowDirectMessages !== undefined) {
    values.allowDirectMessages = input.allowDirectMessages;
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