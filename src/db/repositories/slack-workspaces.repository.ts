import { eq, sql } from "drizzle-orm";
import { getDb } from "../client";
import { slackWorkspaces } from "../schema";

export async function findWorkspaceByTeamId(slackTeamId: string) {
  const teamId = slackTeamId.trim();

  if (!teamId) {
    return null;
  }

  const [workspace] = await getDb()
    .select()
    .from(slackWorkspaces)
    .where(eq(slackWorkspaces.slackTeamId, teamId))
    .limit(1);

  return workspace ?? null;
}

export async function upsertWorkspace(input: {
  slackTeamId: string;
  teamName?: string | null;
  botUserId?: string | null;
  accessTokenEncrypted?: string | null;
}) {
  const teamId = input.slackTeamId.trim();

  if (!teamId) {
    throw new Error("slackTeamId is required to upsert a workspace.");
  }

  const now = new Date();

  const [workspace] = await getDb()
    .insert(slackWorkspaces)
    .values({
      slackTeamId: teamId,
      teamName: input.teamName ?? null,
      botUserId: input.botUserId ?? null,
      accessTokenEncrypted: input.accessTokenEncrypted ?? null,
      installedAt: now
    })
    .onConflictDoUpdate({
      target: slackWorkspaces.slackTeamId,
      set: {
        teamName: sql`coalesce(excluded.team_name, ${slackWorkspaces.teamName})`,
        botUserId: sql`coalesce(excluded.bot_user_id, ${slackWorkspaces.botUserId})`,
        accessTokenEncrypted: sql`coalesce(excluded.access_token_encrypted, ${slackWorkspaces.accessTokenEncrypted})`,
        installedAt: sql`coalesce(${slackWorkspaces.installedAt}, excluded.installed_at)`,
        updatedAt: now
      }
    })
    .returning();

  return workspace;
}