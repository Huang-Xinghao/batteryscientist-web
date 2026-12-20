import { request } from "./client";

export type ModelProtocol = "openai_chat" | "anthropic_messages";
export type ModelProfile = {
  id: string;
  name: string;
  protocol: ModelProtocol;
  base_url: string;
  model: string;
  api_key_env?: string;
  api_key?: string;
  has_api_key?: boolean;
  timeout?: number;
  stream?: boolean;
  max_tokens?: number | null;
  user_agent?: string | null;
};
export type ModelSettings = {
  version: number;
  revision: string;
  default: string;
  profiles: ModelProfile[];
  roles: Record<string, string>;
  source: "environment" | "file";
  activation: string;
};
export type ConnectionTest = {
  ok: boolean;
  message: string;
  elapsed_seconds?: number;
  error?: string;
  request_id?: string | null;
  http_status?: number | null;
};

export const modelConnections = {
  get: () => request<ModelSettings>("/model-connections"),
  save: (settings: ModelSettings) =>
    request<ModelSettings>("/model-connections", {
      method: "PUT",
      body: JSON.stringify({
        revision: settings.revision,
        default: settings.default,
        roles: settings.roles,
        profiles: settings.profiles.map((profile) => {
          const saved = { ...profile };
          delete saved.has_api_key;
          return saved;
        }),
      }),
    }),
  test: (revision: string, profile_id: string, kind: "text" | "tools") =>
    request<ConnectionTest>("/model-connections/test", {
      method: "POST",
      body: JSON.stringify({ revision, profile_id, kind }),
    }),
};
