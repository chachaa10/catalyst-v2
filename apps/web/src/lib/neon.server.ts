import { createNeon } from "@neon/ai-sdk-provider";
import { createRealtime, rawSql } from "@neon/realtime/server";
import type { RawSqlQuery, RealtimeDirectServer } from "@neon/realtime/server";
import { Files } from "files-sdk";
import { neon as neonStorageAdapter } from "files-sdk/neon";

import { ENV } from "@/env.server";

export interface RealtimePingRow {
  id: string;
  message: string;
  createdAt: string;
}

export const realtimePingsQuery = rawSql<RealtimePingRow>(
  'SELECT "id", "message", "createdAt" FROM "realtime_ping" ORDER BY "createdAt" DESC LIMIT 20'
);

const parseUrl = (value: string, name: string) => {
  if (!URL.canParse(value)) {
    throw new Error(`${name} must be a valid absolute URL`);
  }

  return new URL(value);
};

const databaseName = () =>
  parseUrl(ENV.DATABASE_URL, "DATABASE_URL").pathname.replace(/^\//u, "");

let realtimeServer: RealtimeDirectServer<RawSqlQuery<unknown>> | undefined;

export const getRealtime = () => {
  realtimeServer ??= createRealtime({
    db: databaseName(),
    secret: ENV.NEON_REALTIME_SECRET,
    url: ENV.NEON_REALTIME_URL,
  });

  return realtimeServer;
};

let storageClient: Files | undefined;

export const getStorage = () => {
  storageClient ??= new Files({
    adapter: neonStorageAdapter({
      accessKeyId: ENV.AWS_ACCESS_KEY_ID,
      bucket: "assets",
      endpoint: ENV.AWS_ENDPOINT_URL_S3,
      region: ENV.AWS_REGION,
      secretAccessKey: ENV.AWS_SECRET_ACCESS_KEY,
    }),
  });

  return storageClient;
};

export const neonFunctionUrl = (name: string, path = "") =>
  `https://${ENV.NEON_BRANCH_ID}-${name}${ENV.NEON_FUNCTION_HOST_SUFFIX}/${path}`;

let gatewayProvider: ReturnType<typeof createNeon> | undefined;

const getGateway = () => {
  gatewayProvider ??= createNeon({
    apiKey: ENV.NEON_AI_GATEWAY_TOKEN,
    baseURL: ENV.NEON_AI_GATEWAY_BASE_URL,
  });

  return gatewayProvider;
};

export const getGatewayModel = () => getGateway()("gpt-5-mini");
