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
  'SELECT "id"::text AS "id", "action" AS "message", "created_at"::text AS "createdAt" FROM "audit_logs" WHERE "entity_type" = \'realtime_probe\' ORDER BY "createdAt" DESC LIMIT 20'
);

const databaseName = () => {
  if (!URL.canParse(ENV.DATABASE_URL)) {
    return "neondb";
  }

  const pathStart = ENV.DATABASE_URL.indexOf(
    "/",
    ENV.DATABASE_URL.indexOf("://") + 3
  );

  if (pathStart === -1) {
    return "neondb";
  }

  return ENV.DATABASE_URL.slice(pathStart + 1).split(/[?#]/u)[0] ?? "neondb";
};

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
