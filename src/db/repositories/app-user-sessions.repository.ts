import { and, desc, eq, gt, isNull, lt, or, type SQL } from "drizzle-orm";
import { getDb } from "../client";
import { appUserSessions, type AppUserSession, type NewAppUserSession } from "../schema";

export type AppUserSessionData = {
  refreshTokenHash?: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  expiresAt?: Date;
  revokedAt?: Date | null;
  metadataJson?: unknown | null;
};

export type CreateAppUserSessionInput = AppUserSessionData & {
  userId: string;
  refreshTokenHash: string;
  expiresAt: Date;
};

export type UpdateAppUserSessionInput = AppUserSessionData;

export type ListAppUserSessionsInput = {
  userId?: string;
  activeOnly?: boolean;
  includeExpired?: boolean;
  includeRevoked?: boolean;
  limit?: number;
  offset?: number;
};

export async function findAppUserSessionById(input: {
  sessionId: string;
}): Promise<AppUserSession | null> {
  const db = getDb();

  const [session] = await db
    .select()
    .from(appUserSessions)
    .where(eq(appUserSessions.id, input.sessionId))
    .limit(1);

  return session ?? null;
}

export async function findAppUserSessionByRefreshTokenHash(input: {
  refreshTokenHash: string;
}): Promise<AppUserSession | null> {
  const db = getDb();

  const [session] = await db
    .select()
    .from(appUserSessions)
    .where(
      eq(
        appUserSessions.refreshTokenHash,
        normalizeRequiredText(input.refreshTokenHash, "refreshTokenHash")
      )
    )
    .limit(1);

  return session ?? null;
}

export async function findActiveAppUserSessionByRefreshTokenHash(input: {
  refreshTokenHash: string;
  now?: Date;
}): Promise<AppUserSession | null> {
  const db = getDb();
  const now = input.now ?? new Date();

  const [session] = await db
    .select()
    .from(appUserSessions)
    .where(
      and(
        eq(
          appUserSessions.refreshTokenHash,
          normalizeRequiredText(input.refreshTokenHash, "refreshTokenHash")
        ),
        isNull(appUserSessions.revokedAt),
        gt(appUserSessions.expiresAt, now)
      )
    )
    .limit(1);

  return session ?? null;
}

export async function listAppUserSessions(
  input: ListAppUserSessionsInput = {}
): Promise<AppUserSession[]> {
  const db = getDb();
  const conditions: SQL[] = [];
  const now = new Date();

  if (input.userId) {
    conditions.push(eq(appUserSessions.userId, input.userId));
  }

  if (input.activeOnly) {
    conditions.push(isNull(appUserSessions.revokedAt));
    conditions.push(gt(appUserSessions.expiresAt, now));
  } else {
    if (!input.includeRevoked) {
      conditions.push(isNull(appUserSessions.revokedAt));
    }

    if (!input.includeExpired) {
      conditions.push(gt(appUserSessions.expiresAt, now));
    }
  }

  return db
    .select()
    .from(appUserSessions)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(appUserSessions.createdAt))
    .limit(normalizeLimit(input.limit))
    .offset(normalizeOffset(input.offset));
}

export async function createAppUserSession(
  input: CreateAppUserSessionInput
): Promise<AppUserSession> {
  const db = getDb();
  const values = buildNewAppUserSession(input);

  const [session] = await db.insert(appUserSessions).values(values).returning();

  if (!session) {
    throw new Error("Failed to create app user session.");
  }

  return session;
}

export async function updateAppUserSession(input: {
  sessionId: string;
  data: UpdateAppUserSessionInput;
}): Promise<AppUserSession | null> {
  const db = getDb();
  const values = buildAppUserSessionPatch(input.data);

  if (Object.keys(values).length === 0) {
    return findAppUserSessionById({
      sessionId: input.sessionId
    });
  }

  values.updatedAt = new Date();

  const [session] = await db
    .update(appUserSessions)
    .set(values)
    .where(eq(appUserSessions.id, input.sessionId))
    .returning();

  return session ?? null;
}

export async function revokeAppUserSession(input: {
  sessionId: string;
  revokedAt?: Date;
}): Promise<AppUserSession | null> {
  return updateAppUserSession({
    sessionId: input.sessionId,
    data: {
      revokedAt: input.revokedAt ?? new Date()
    }
  });
}

export async function revokeAppUserSessionByRefreshTokenHash(input: {
  refreshTokenHash: string;
  revokedAt?: Date;
}): Promise<AppUserSession | null> {
  const session = await findAppUserSessionByRefreshTokenHash({
    refreshTokenHash: input.refreshTokenHash
  });

  if (!session) {
    return null;
  }

  return revokeAppUserSession({
    sessionId: session.id,
    revokedAt: input.revokedAt
  });
}

export async function revokeAllAppUserSessions(input: {
  userId: string;
  exceptSessionId?: string;
  revokedAt?: Date;
}): Promise<number> {
  const db = getDb();
  const revokedAt = input.revokedAt ?? new Date();

  const sessions = await db
    .select({
      id: appUserSessions.id
    })
    .from(appUserSessions)
    .where(and(eq(appUserSessions.userId, input.userId), isNull(appUserSessions.revokedAt)));

  const sessionIds = sessions
    .map((session) => session.id)
    .filter((sessionId) => sessionId !== input.exceptSessionId);

  if (sessionIds.length === 0) {
    return 0;
  }

  let revokedCount = 0;

  for (const sessionId of sessionIds) {
    const [updated] = await db
      .update(appUserSessions)
      .set({
        revokedAt,
        updatedAt: revokedAt
      })
      .where(eq(appUserSessions.id, sessionId))
      .returning({ id: appUserSessions.id });

    if (updated) {
      revokedCount += 1;
    }
  }

  return revokedCount;
}

export async function deleteAppUserSession(input: { sessionId: string }): Promise<boolean> {
  const db = getDb();

  const deleted = await db
    .delete(appUserSessions)
    .where(eq(appUserSessions.id, input.sessionId))
    .returning({ id: appUserSessions.id });

  return deleted.length > 0;
}

export async function deleteExpiredOrRevokedAppUserSessions(
  input: {
    olderThan?: Date;
  } = {}
): Promise<number> {
  const db = getDb();
  const olderThan = input.olderThan ?? new Date();

  const deleted = await db
    .delete(appUserSessions)
    .where(or(lt(appUserSessions.expiresAt, olderThan), lt(appUserSessions.revokedAt, olderThan)))
    .returning({ id: appUserSessions.id });

  return deleted.length;
}

function buildNewAppUserSession(input: CreateAppUserSessionInput): NewAppUserSession {
  return {
    userId: normalizeRequiredText(input.userId, "userId"),
    refreshTokenHash: normalizeRequiredText(input.refreshTokenHash, "refreshTokenHash"),
    userAgent: normalizeNullableText(input.userAgent),
    ipAddress: normalizeNullableText(input.ipAddress),
    expiresAt: normalizeFutureDate(input.expiresAt, "expiresAt"),
    revokedAt: input.revokedAt ?? null,
    metadataJson: input.metadataJson ?? null
  };
}

function buildAppUserSessionPatch(input: UpdateAppUserSessionInput): Partial<NewAppUserSession> {
  const values: Partial<NewAppUserSession> = {};

  if (input.refreshTokenHash !== undefined) {
    values.refreshTokenHash = normalizeRequiredText(input.refreshTokenHash, "refreshTokenHash");
  }

  if (input.userAgent !== undefined) {
    values.userAgent = normalizeNullableText(input.userAgent);
  }

  if (input.ipAddress !== undefined) {
    values.ipAddress = normalizeNullableText(input.ipAddress);
  }

  if (input.expiresAt !== undefined) {
    values.expiresAt = normalizeDate(input.expiresAt, "expiresAt");
  }

  if (input.revokedAt !== undefined) {
    values.revokedAt = input.revokedAt;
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

function normalizeDate(value: Date, fieldName: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new Error(`${fieldName} must be a valid Date.`);
  }

  return value;
}

function normalizeFutureDate(value: Date, fieldName: string): Date {
  const date = normalizeDate(value, fieldName);

  if (date <= new Date()) {
    throw new Error(`${fieldName} must be in the future.`);
  }

  return date;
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