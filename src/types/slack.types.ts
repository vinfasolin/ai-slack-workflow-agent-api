import type { FastifyRequest } from "fastify";

export type RawBodyRequest = FastifyRequest;

export type SlackFile = {
  id?: string;
  name?: string;
  title?: string;
  mimetype?: string;
  filetype?: string;
  url_private?: string;
  url_private_download?: string;
  size?: number;
  [key: string]: unknown;
};

export type SlackEvent = {
  type: string;
  user?: string;
  bot_id?: string;
  text?: string;
  channel?: string;
  ts?: string;
  thread_ts?: string;
  files?: SlackFile[];
  [key: string]: unknown;
};

export type SlackEventEnvelope = {
  token?: string;
  team_id?: string;
  api_app_id?: string;
  event_id?: string;
  event_time?: number;
  type: "url_verification" | "event_callback" | string;
  challenge?: string;
  event?: SlackEvent;
  authorizations?: unknown[];
  is_ext_shared_channel?: boolean;
  event_context?: string;
  [key: string]: unknown;
};

export type SlackSlashCommandBody = {
  token?: string;
  team_id: string;
  team_domain?: string;
  enterprise_id?: string;
  enterprise_name?: string;
  channel_id: string;
  channel_name?: string;
  user_id: string;
  user_name?: string;
  command: string;
  text?: string;
  response_url?: string;
  trigger_id?: string;
  api_app_id?: string;
  [key: string]: unknown;
};

export type SlackCommandPayload = SlackSlashCommandBody;

export type SlackInteractionPayload = {
  type: string;
  team?: {
    id: string;
    domain?: string;
  };
  user?: {
    id: string;
    username?: string;
    name?: string;
  };
  channel?: {
    id: string;
    name?: string;
  };
  response_url?: string;
  trigger_id?: string;
  actions?: unknown[];
  view?: unknown;
  [key: string]: unknown;
};