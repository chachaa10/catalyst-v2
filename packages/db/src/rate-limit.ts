import type { DatabaseClient } from "./index.js";

export interface RateLimitRule {
  readonly max: number;
  readonly window: number;
}

export interface RateLimitState {
  readonly allowed: boolean;
  readonly count: number;
  readonly limit: number;
  readonly remaining: number;
  readonly resetAt: number;
  readonly retryAfter: number;
}

export interface RateLimitDatabase {
  readonly raw: DatabaseClient["raw"];
  readonly query: DatabaseClient["query"];
}

export const RATE_LIMITS = {
  ai: { max: 6, window: 60 },
  api: { max: 100, window: 60 },
  auth: { max: 10, window: 60 },
} as const;

const CLEANUP_MS = 24 * 60 * 60 * 1000;

export const consumeRateLimit = async (
  database: RateLimitDatabase,
  key: string,
  rule: RateLimitRule
) => {
  const now = Date.now();
  const cutoff = now - rule.window * 1000;
  const expiry = now - CLEANUP_MS;

  const plan = database.raw.sql`
    WITH expired AS (
      DELETE FROM "rate_limits" WHERE "last_request" < ${expiry}
    )
    INSERT INTO "rate_limits" ("rate_key", "count", "last_request")
    VALUES (${key}, 1, ${now})
    ON CONFLICT ("rate_key") DO UPDATE SET
      "count" = CASE
        WHEN "rate_limits"."last_request" <= ${cutoff} THEN 1
        WHEN "rate_limits"."count" <= ${rule.max} THEN "rate_limits"."count" + 1
        ELSE "rate_limits"."count"
      END,
      "last_request" = CASE
        WHEN "rate_limits"."last_request" <= ${cutoff} THEN ${now}
        ELSE "rate_limits"."last_request"
      END
    RETURNING "count", "last_request" AS "lastRequest"
  `
    .returnsRow({ count: "pg/int4@1", lastRequest: "pg/int8@1" })
    .build();

  const rows = (await database.query(plan)) as {
    count: number;
    lastRequest: bigint;
  }[];

  const [row] = rows;

  if (!row) {
    throw new Error("The rate limit counter did not return a row.");
  }

  const { count } = row;
  const windowStart = Number(row.lastRequest);
  const resetAt = windowStart + rule.window * 1000;
  const allowed = count <= rule.max;

  return {
    allowed,
    count,
    limit: rule.max,
    remaining: Math.max(0, rule.max - count),
    resetAt,
    retryAfter: allowed ? 0 : Math.max(1, Math.ceil((resetAt - now) / 1000)),
  };
};
