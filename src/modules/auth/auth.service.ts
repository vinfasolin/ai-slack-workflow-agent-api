import * as argon2 from "argon2";
import { OAuth2Client } from "google-auth-library";
import { createHash, randomBytes } from "node:crypto";
import {
  assertGoogleLoginEnabled,
  authConfig,
  getRefreshTokenExpiresAt,
  normalizeEmail,
  type AppUserRole
} from "../../config/auth";
import {
  attachGoogleAccountToAppUser,
  createAppUser,
  findAppUserByEmail,
  findAppUserByGoogleSub,
  findAppUserById,
  markAppUserLastLogin,
  updateAppUser,
  updateAppUserPassword
} from "../../db/repositories/app-users.repository";
import {
  createAppUserSession,
  findActiveAppUserSessionByRefreshTokenHash,
  revokeAllAppUserSessions,
  revokeAppUserSession,
  revokeAppUserSessionByRefreshTokenHash
} from "../../db/repositories/app-user-sessions.repository";
import type { AppUser } from "../../db/schema";

const REFRESH_TOKEN_BYTES = 48;

export type AuthServiceErrorCode =
  | "AUTH_INVALID_CREDENTIALS"
  | "AUTH_EMAIL_ALREADY_EXISTS"
  | "AUTH_USER_NOT_FOUND"
  | "AUTH_USER_INACTIVE"
  | "AUTH_PASSWORD_REQUIRED"
  | "AUTH_PASSWORD_TOO_SHORT"
  | "AUTH_PASSWORD_TOO_LONG"
  | "AUTH_CURRENT_PASSWORD_REQUIRED"
  | "AUTH_CURRENT_PASSWORD_INVALID"
  | "AUTH_GOOGLE_NOT_CONFIGURED"
  | "AUTH_GOOGLE_TOKEN_INVALID"
  | "AUTH_GOOGLE_EMAIL_NOT_VERIFIED"
  | "AUTH_GOOGLE_ACCOUNT_CONFLICT"
  | "AUTH_REFRESH_TOKEN_INVALID";

export class AuthServiceError extends Error {
  public readonly code: AuthServiceErrorCode;
  public readonly statusCode: number;
  public readonly field?: string;

  public constructor(input: {
    code: AuthServiceErrorCode;
    message: string;
    statusCode: number;
    field?: string;
  }) {
    super(input.message);

    this.name = "AuthServiceError";
    this.code = input.code;
    this.statusCode = input.statusCode;
    this.field = input.field;
  }
}

export type AuthRequestMeta = {
  userAgent?: string | null;
  ipAddress?: string | null;
};

export type AuthAccessTokenPayload = {
  sub: string;
  userId: string;
  sessionId: string;
  email: string;
  role: string;
  type: "access";
};

export type SignAccessToken = (
  payload: AuthAccessTokenPayload,
  options: {
    expiresIn: string;
  }
) => Promise<string> | string;

export type AuthUserResponse = {
  id: string;
  name: string;
  email: string;
  emailNormalized: string;
  avatarUrl: string | null;
  role: string;
  isActive: boolean;
  emailVerified: boolean;
  hasPassword: boolean;
  hasGoogleAccount: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AuthSessionResponse = {
  user: AuthUserResponse;
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: string;
  refreshTokenExpiresAt: string;
  sessionId: string;
};

export type RegisterWithEmailInput = {
  name: string;
  email: string;
  password: string;
  requestMeta?: AuthRequestMeta;
  signAccessToken: SignAccessToken;
};

export type LoginWithEmailInput = {
  email: string;
  password: string;
  requestMeta?: AuthRequestMeta;
  signAccessToken: SignAccessToken;
};

export type LoginWithGoogleInput = {
  idToken: string;
  requestMeta?: AuthRequestMeta;
  signAccessToken: SignAccessToken;
};

export type RefreshAuthSessionInput = {
  refreshToken: string;
  requestMeta?: AuthRequestMeta;
  signAccessToken: SignAccessToken;
};

export type LogoutAuthSessionInput = {
  refreshToken: string;
};

export type UpdateAuthenticatedUserProfileInput = {
  userId: string;
  name?: string;
  email?: string;
  avatarUrl?: string | null;
};

export type ChangeAuthenticatedUserPasswordInput = {
  userId: string;
  currentSessionId?: string;
  currentPassword?: string;
  newPassword: string;
};

type GoogleProfile = {
  googleSub: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  emailVerified: boolean;
};

let googleOAuthClient: OAuth2Client | null = null;

export async function registerWithEmail(
  input: RegisterWithEmailInput
): Promise<AuthSessionResponse> {
  const name = normalizeRequiredText(input.name, "name");
  const email = normalizeRequiredEmail(input.email);
  const password = normalizeRequiredPassword(input.password);

  const existingUser = await findAppUserByEmail({ email });

  if (existingUser) {
    throw new AuthServiceError({
      code: "AUTH_EMAIL_ALREADY_EXISTS",
      message: "This email is already registered.",
      statusCode: 409,
      field: "email"
    });
  }

  const passwordHash = await hashPassword(password);

  const user = await createAppUser({
    name,
    email,
    passwordHash,
    role: authConfig.defaults.appUserRole,
    isActive: true,
    emailVerified: false
  });

  const loggedUser = await markAppUserLastLogin({
    userId: user.id
  });

  return createAuthenticatedSession({
    user: loggedUser ?? user,
    requestMeta: input.requestMeta,
    signAccessToken: input.signAccessToken
  });
}

export async function loginWithEmail(input: LoginWithEmailInput): Promise<AuthSessionResponse> {
  const email = normalizeRequiredEmail(input.email);
  const password = normalizeRequiredText(input.password, "password");

  const user = await findAppUserByEmail({ email });

  if (!user || !user.isActive) {
    throwInvalidCredentials();
  }

  if (!user.passwordHash) {
    throw new AuthServiceError({
      code: "AUTH_INVALID_CREDENTIALS",
      message: "This account does not have a password login configured.",
      statusCode: 401,
      field: "password"
    });
  }

  const passwordMatches = await verifyPassword(user.passwordHash, password);

  if (!passwordMatches) {
    throwInvalidCredentials();
  }

  const loggedUser = await markAppUserLastLogin({
    userId: user.id
  });

  return createAuthenticatedSession({
    user: loggedUser ?? user,
    requestMeta: input.requestMeta,
    signAccessToken: input.signAccessToken
  });
}

export async function loginWithGoogle(input: LoginWithGoogleInput): Promise<AuthSessionResponse> {
  const profile = await verifyGoogleIdToken(input.idToken);

  let user = await findAppUserByGoogleSub({
    googleSub: profile.googleSub
  });

  if (user) {
    user = await syncGoogleProfileToUser({
      user,
      profile
    });
  } else {
    const existingUserByEmail = await findAppUserByEmail({
      email: profile.email
    });

    if (existingUserByEmail) {
      if (existingUserByEmail.googleSub && existingUserByEmail.googleSub !== profile.googleSub) {
        throw new AuthServiceError({
          code: "AUTH_GOOGLE_ACCOUNT_CONFLICT",
          message: "This email is already linked to another Google account.",
          statusCode: 409,
          field: "email"
        });
      }

      user = await attachGoogleAccountToAppUser({
        userId: existingUserByEmail.id,
        googleSub: profile.googleSub,
        avatarUrl: profile.avatarUrl,
        emailVerified: profile.emailVerified
      });

      if (!user) {
        throw new AuthServiceError({
          code: "AUTH_USER_NOT_FOUND",
          message: "User not found.",
          statusCode: 404
        });
      }

      user = await syncGoogleProfileToUser({
        user,
        profile
      });
    } else {
      user = await createAppUser({
        name: profile.name,
        email: profile.email,
        passwordHash: null,
        googleSub: profile.googleSub,
        avatarUrl: profile.avatarUrl,
        role: authConfig.defaults.appUserRole,
        isActive: true,
        emailVerified: profile.emailVerified
      });
    }
  }

  if (!user.isActive) {
    throw new AuthServiceError({
      code: "AUTH_USER_INACTIVE",
      message: "This user is inactive.",
      statusCode: 403
    });
  }

  const loggedUser = await markAppUserLastLogin({
    userId: user.id
  });

  return createAuthenticatedSession({
    user: loggedUser ?? user,
    requestMeta: input.requestMeta,
    signAccessToken: input.signAccessToken
  });
}

export async function refreshAuthSession(
  input: RefreshAuthSessionInput
): Promise<AuthSessionResponse> {
  const refreshToken = normalizeRequiredText(input.refreshToken, "refreshToken");
  const refreshTokenHash = hashRefreshToken(refreshToken);

  const currentSession = await findActiveAppUserSessionByRefreshTokenHash({
    refreshTokenHash
  });

  if (!currentSession) {
    throw new AuthServiceError({
      code: "AUTH_REFRESH_TOKEN_INVALID",
      message: "Invalid or expired refresh token.",
      statusCode: 401
    });
  }

  const user = await findAppUserById({
    userId: currentSession.userId
  });

  if (!user || !user.isActive) {
    await revokeAppUserSession({
      sessionId: currentSession.id
    });

    throw new AuthServiceError({
      code: "AUTH_REFRESH_TOKEN_INVALID",
      message: "Invalid or expired refresh token.",
      statusCode: 401
    });
  }

  await revokeAppUserSession({
    sessionId: currentSession.id
  });

  return createAuthenticatedSession({
    user,
    requestMeta: input.requestMeta,
    signAccessToken: input.signAccessToken
  });
}

export async function logoutAuthSession(input: LogoutAuthSessionInput): Promise<{
  revoked: boolean;
}> {
  const refreshToken = input.refreshToken?.trim();

  if (!refreshToken) {
    return {
      revoked: false
    };
  }

  const refreshTokenHash = hashRefreshToken(refreshToken);

  const session = await revokeAppUserSessionByRefreshTokenHash({
    refreshTokenHash
  });

  return {
    revoked: Boolean(session)
  };
}

export async function getAuthenticatedUser(input: {
  userId: string;
}): Promise<AuthUserResponse> {
  const user = await findAppUserById({
    userId: input.userId
  });

  if (!user) {
    throw new AuthServiceError({
      code: "AUTH_USER_NOT_FOUND",
      message: "User not found.",
      statusCode: 404
    });
  }

  if (!user.isActive) {
    throw new AuthServiceError({
      code: "AUTH_USER_INACTIVE",
      message: "This user is inactive.",
      statusCode: 403
    });
  }

  return toAuthUserResponse(user);
}

export async function updateAuthenticatedUserProfile(
  input: UpdateAuthenticatedUserProfileInput
): Promise<AuthUserResponse> {
  const user = await findAppUserById({
    userId: input.userId
  });

  if (!user) {
    throw new AuthServiceError({
      code: "AUTH_USER_NOT_FOUND",
      message: "User not found.",
      statusCode: 404
    });
  }

  if (!user.isActive) {
    throw new AuthServiceError({
      code: "AUTH_USER_INACTIVE",
      message: "This user is inactive.",
      statusCode: 403
    });
  }

  const data: {
    name?: string;
    email?: string;
    avatarUrl?: string | null;
    emailVerified?: boolean;
  } = {};

  if (input.name !== undefined) {
    data.name = normalizeRequiredText(input.name, "name");
  }

  if (input.avatarUrl !== undefined) {
    data.avatarUrl = normalizeNullableText(input.avatarUrl);
  }

  if (input.email !== undefined) {
    const email = normalizeRequiredEmail(input.email);
    const emailNormalized = normalizeEmail(email);

    if (emailNormalized !== user.emailNormalized) {
      const existingUser = await findAppUserByEmail({
        email
      });

      if (existingUser && existingUser.id !== user.id) {
        throw new AuthServiceError({
          code: "AUTH_EMAIL_ALREADY_EXISTS",
          message: "This email is already registered.",
          statusCode: 409,
          field: "email"
        });
      }

      data.email = email;
      data.emailVerified = false;
    }
  }

  const updatedUser = await updateAppUser({
    userId: input.userId,
    data
  });

  if (!updatedUser) {
    throw new AuthServiceError({
      code: "AUTH_USER_NOT_FOUND",
      message: "User not found.",
      statusCode: 404
    });
  }

  return toAuthUserResponse(updatedUser);
}

export async function changeAuthenticatedUserPassword(
  input: ChangeAuthenticatedUserPasswordInput
): Promise<AuthUserResponse> {
  const user = await findAppUserById({
    userId: input.userId
  });

  if (!user) {
    throw new AuthServiceError({
      code: "AUTH_USER_NOT_FOUND",
      message: "User not found.",
      statusCode: 404
    });
  }

  if (!user.isActive) {
    throw new AuthServiceError({
      code: "AUTH_USER_INACTIVE",
      message: "This user is inactive.",
      statusCode: 403
    });
  }

  const newPassword = normalizeRequiredPassword(input.newPassword);

  if (user.passwordHash) {
    if (!input.currentPassword) {
      throw new AuthServiceError({
        code: "AUTH_CURRENT_PASSWORD_REQUIRED",
        message: "Current password is required.",
        statusCode: 400,
        field: "currentPassword"
      });
    }

    const currentPasswordMatches = await verifyPassword(user.passwordHash, input.currentPassword);

    if (!currentPasswordMatches) {
      throw new AuthServiceError({
        code: "AUTH_CURRENT_PASSWORD_INVALID",
        message: "Current password is invalid.",
        statusCode: 401,
        field: "currentPassword"
      });
    }
  }

  const passwordHash = await hashPassword(newPassword);

  const updatedUser = await updateAppUserPassword({
    userId: input.userId,
    passwordHash
  });

  if (!updatedUser) {
    throw new AuthServiceError({
      code: "AUTH_USER_NOT_FOUND",
      message: "User not found.",
      statusCode: 404
    });
  }

  await revokeAllAppUserSessions({
    userId: input.userId,
    exceptSessionId: input.currentSessionId
  });

  return toAuthUserResponse(updatedUser);
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id
  });
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(passwordHash, password);
  } catch {
    return false;
  }
}

export function generateRefreshToken(): string {
  return randomBytes(REFRESH_TOKEN_BYTES).toString("base64url");
}

export function hashRefreshToken(refreshToken: string): string {
  return createHash("sha256").update(refreshToken, "utf8").digest("hex");
}

export function buildAccessTokenPayload(input: {
  user: AppUser;
  sessionId: string;
}): AuthAccessTokenPayload {
  return {
    sub: input.user.id,
    userId: input.user.id,
    sessionId: input.sessionId,
    email: input.user.emailNormalized,
    role: input.user.role,
    type: "access"
  };
}

export function toAuthUserResponse(user: AppUser): AuthUserResponse {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailNormalized: user.emailNormalized,
    avatarUrl: user.avatarUrl,
    role: user.role,
    isActive: user.isActive,
    emailVerified: user.emailVerified,
    hasPassword: Boolean(user.passwordHash),
    hasGoogleAccount: Boolean(user.googleSub),
    lastLoginAt: toIsoStringOrNull(user.lastLoginAt),
    createdAt: toIsoString(user.createdAt),
    updatedAt: toIsoString(user.updatedAt)
  };
}

async function createAuthenticatedSession(input: {
  user: AppUser;
  requestMeta?: AuthRequestMeta;
  signAccessToken: SignAccessToken;
}): Promise<AuthSessionResponse> {
  const refreshToken = generateRefreshToken();
  const refreshTokenHash = hashRefreshToken(refreshToken);
  const refreshTokenExpiresAt = getRefreshTokenExpiresAt();

  const session = await createAppUserSession({
    userId: input.user.id,
    refreshTokenHash,
    userAgent: input.requestMeta?.userAgent,
    ipAddress: input.requestMeta?.ipAddress,
    expiresAt: refreshTokenExpiresAt
  });

  const accessToken = await input.signAccessToken(
    buildAccessTokenPayload({
      user: input.user,
      sessionId: session.id
    }),
    {
      expiresIn: authConfig.jwt.expiresIn
    }
  );

  return {
    user: toAuthUserResponse(input.user),
    accessToken,
    refreshToken,
    tokenType: "Bearer",
    expiresIn: authConfig.jwt.expiresIn,
    refreshTokenExpiresAt: session.expiresAt.toISOString(),
    sessionId: session.id
  };
}

async function verifyGoogleIdToken(idToken: string): Promise<GoogleProfile> {
  const normalizedIdToken = normalizeRequiredText(idToken, "idToken");

  try {
    assertGoogleLoginEnabled();
  } catch {
    throw new AuthServiceError({
      code: "AUTH_GOOGLE_NOT_CONFIGURED",
      message: "Google login is not configured.",
      statusCode: 503
    });
  }

  const clientId = authConfig.google.clientId;

  if (!clientId) {
    throw new AuthServiceError({
      code: "AUTH_GOOGLE_NOT_CONFIGURED",
      message: "Google login is not configured.",
      statusCode: 503
    });
  }

  try {
    const ticket = await getGoogleOAuthClient(clientId).verifyIdToken({
      idToken: normalizedIdToken,
      audience: clientId
    });

    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email) {
      throw new AuthServiceError({
        code: "AUTH_GOOGLE_TOKEN_INVALID",
        message: "Invalid Google token.",
        statusCode: 401
      });
    }

    if (payload.email_verified !== true) {
      throw new AuthServiceError({
        code: "AUTH_GOOGLE_EMAIL_NOT_VERIFIED",
        message: "Google account email is not verified.",
        statusCode: 401,
        field: "email"
      });
    }

    const email = normalizeRequiredEmail(payload.email);
    const name = normalizeOptionalText(payload.name) ?? email.split("@")[0] ?? "User";

    return {
      googleSub: payload.sub,
      email,
      name,
      avatarUrl: normalizeNullableText(payload.picture),
      emailVerified: true
    };
  } catch (error) {
    if (error instanceof AuthServiceError) {
      throw error;
    }

    throw new AuthServiceError({
      code: "AUTH_GOOGLE_TOKEN_INVALID",
      message: "Invalid Google token.",
      statusCode: 401
    });
  }
}

async function syncGoogleProfileToUser(input: {
  user: AppUser;
  profile: GoogleProfile;
}): Promise<AppUser> {
  const user = input.user;
  const profile = input.profile;
  const profileEmailNormalized = normalizeEmail(profile.email);

  if (!user.isActive) {
    throw new AuthServiceError({
      code: "AUTH_USER_INACTIVE",
      message: "This user is inactive.",
      statusCode: 403
    });
  }

  if (profileEmailNormalized !== user.emailNormalized) {
    const existingUser = await findAppUserByEmail({
      email: profile.email
    });

    if (existingUser && existingUser.id !== user.id) {
      throw new AuthServiceError({
        code: "AUTH_GOOGLE_ACCOUNT_CONFLICT",
        message: "This Google account email is already linked to another user.",
        statusCode: 409,
        field: "email"
      });
    }
  }

  const updatedUser = await updateAppUser({
    userId: user.id,
    data: {
      email: profile.email,
      googleSub: profile.googleSub,
      avatarUrl: profile.avatarUrl,
      emailVerified: profile.emailVerified,
      name: user.name?.trim() ? user.name : profile.name
    }
  });

  if (!updatedUser) {
    throw new AuthServiceError({
      code: "AUTH_USER_NOT_FOUND",
      message: "User not found.",
      statusCode: 404
    });
  }

  return updatedUser;
}

function getGoogleOAuthClient(clientId: string): OAuth2Client {
  if (!googleOAuthClient) {
    googleOAuthClient = new OAuth2Client(clientId);
  }

  return googleOAuthClient;
}

function throwInvalidCredentials(): never {
  throw new AuthServiceError({
    code: "AUTH_INVALID_CREDENTIALS",
    message: "Invalid email or password.",
    statusCode: 401
  });
}

function normalizeRequiredPassword(value: string): string {
  const password = normalizeRequiredText(value, "password");

  if (password.length < authConfig.password.minLength) {
    throw new AuthServiceError({
      code: "AUTH_PASSWORD_TOO_SHORT",
      message: `Password must have at least ${authConfig.password.minLength} characters.`,
      statusCode: 400,
      field: "password"
    });
  }

  if (password.length > authConfig.password.maxLength) {
    throw new AuthServiceError({
      code: "AUTH_PASSWORD_TOO_LONG",
      message: `Password must have at most ${authConfig.password.maxLength} characters.`,
      statusCode: 400,
      field: "password"
    });
  }

  return password;
}

function normalizeRequiredEmail(value: string): string {
  const email = normalizeRequiredText(value, "email");
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(email)) {
    throw new AuthServiceError({
      code: "AUTH_INVALID_CREDENTIALS",
      message: "A valid email is required.",
      statusCode: 400,
      field: "email"
    });
  }

  return email;
}

function normalizeRequiredText(value: string, fieldName: string): string {
  const trimmed = value.trim();

  if (!trimmed) {
    throw new AuthServiceError({
      code: fieldName === "password" ? "AUTH_PASSWORD_REQUIRED" : "AUTH_INVALID_CREDENTIALS",
      message: `${fieldName} is required.`,
      statusCode: 400,
      field: fieldName
    });
  }

  return trimmed;
}

function normalizeOptionalText(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeNullableText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function toIsoString(value: Date): string {
  return value.toISOString();
}

function toIsoStringOrNull(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}