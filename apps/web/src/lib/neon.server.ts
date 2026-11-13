import { createNeon } from "@neon/ai-sdk-provider";
import { createRealtime, rawSql } from "@neon/realtime/server";
import type { RawSqlQuery, RealtimeDirectServer } from "@neon/realtime/server";
import { Files } from "files-sdk";
import { neon as neonStorageAdapter } from "files-sdk/neon";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { JWTPayload } from "jose";

import { ENV } from "../env.server";

export interface RealtimePingRow {
  id: string;
  message: string;
  createdAt: string;
}

/** Live query used by the realtime probe and by clients that seal it. */
export const realtimePingsQuery = rawSql<RealtimePingRow>(
  'SELECT "id", "message", "createdAt" FROM "realtime_ping" ORDER BY "createdAt" DESC LIMIT 20'
);

const parseUrl = (value: string, name: string): URL => {
  if (!URL.canParse(value)) {
    throw new Error(`${name} must be a valid absolute URL`);
  }
  return new URL(value);
};

const databaseName = (): string =>
  parseUrl(ENV.DATABASE_URL, "DATABASE_URL").pathname.replace(/^\//u, "");

let realtimeServer: RealtimeDirectServer<RawSqlQuery<unknown>> | undefined;

export const getRealtime = (): RealtimeDirectServer<RawSqlQuery<unknown>> => {
  realtimeServer ??= createRealtime({
    db: databaseName(),
    secret: ENV.NEON_REALTIME_SECRET,
    url: ENV.NEON_REALTIME_URL,
  });
  return realtimeServer;
};

let storageClient: Files | undefined;

export const getStorage = (): Files => {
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

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

/** Neon Auth issues tokens with the branch origin as both issuer and audience. */
const authOrigin = (): string =>
  parseUrl(ENV.NEON_AUTH_BASE_URL, "NEON_AUTH_BASE_URL").origin;

export const verifyNeonAuthToken = async (
  token: string
): Promise<JWTPayload> => {
  jwks ??= createRemoteJWKSet(
    parseUrl(ENV.NEON_AUTH_JWKS_URL, "NEON_AUTH_JWKS_URL")
  );
  const { payload } = await jwtVerify(token, jwks, {
    audience: authOrigin(),
    issuer: authOrigin(),
  });
  return payload;
};

export const neonFunctionUrl = (name: string, path = ""): string =>
  `https://${ENV.NEON_BRANCH_ID}-${name}${ENV.NEON_FUNCTION_HOST_SUFFIX}/${path}`;

let gatewayProvider: ReturnType<typeof createNeon> | undefined;

const getGateway = (): ReturnType<typeof createNeon> => {
  gatewayProvider ??= createNeon({
    apiKey: ENV.NEON_AI_GATEWAY_TOKEN,
    baseURL: ENV.NEON_AI_GATEWAY_BASE_URL,
  });
  return gatewayProvider;
};

/** A cheap gateway model. The branch catalog decides which ids resolve. */
export const getGatewayModel = () => getGateway()("gpt-5-mini");
