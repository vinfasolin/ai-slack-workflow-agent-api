import { env } from "./env";

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export type AppUserRole = "owner" | "admin" | "user";
export type WorkspaceMemberRole = "owner" | "admin" | "member";

export const authConfig = {
  jwt: {
    secret: env.JWT_SECRET,
    expiresIn: env.JWT_EXPIRES_IN
  },

  refreshToken: {
    expiresDays: env.REFRESH_TOKEN_EXPIRES_DAYS,
    expiresMs: env.REFRESH_TOKEN_EXPIRES_DAYS * MILLISECONDS_PER_DAY
  },

  google: {
    clientId: env.GOOGLE_CLIENT_ID,
    enabled: Boolean(env.GOOGLE_CLIENT_ID)
  },

  web: {
    appUrl: env.WEB_APP_URL,
    corsOrigins: env.CORS_ORIGINS
  },

  password: {
    minLength: 8,
    maxLength: 128
  },

  defaults: {
    appUserRole: "user" satisfies AppUserRole,
    workspaceMemberRole: "owner" satisfies WorkspaceMemberRole
  }
};

export function getRefreshTokenExpiresAt(from = new Date()): Date {
  return new Date(from.getTime() + authConfig.refreshToken.expiresMs);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function assertGoogleLoginEnabled(): void {
  if (!authConfig.google.clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured.");
  }
}