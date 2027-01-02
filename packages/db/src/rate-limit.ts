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
  readonly execute: DatabaseClient["execute"];
}

export interface ConcurrencyLimit {
  readonly leaseMs: number;
  readonly max: number;
}

export interface ConcurrencyLease {
  readonly expiresAt: number;
  readonly key: string;
}

export const RATE_LIMITS = {
  ai: { max: 6, window: 60 },
  api: { max: 100, window: 60 },
  auth: { max: 30, window: 60 },
  bulkEmail: { max: 30, window: 3600 },
  changeCredentials: { max: 10, window: 60 },
  emailPerRecipientHour: { max: 5, window: 3600 },
  emailPerRecipientMinute: { max: 1, window: 60 },
  emailRequest: { max: 10, window: 60 },
  export: { max: 5, window: 600 },
  message: { max: 30, window: 60 },
  resendRecipient: { max: 1, window: 60 },
  resendUser: { max: 5, window: 3600 },
  signIn: { max: 30, window: 60 },
  signInFailure: { max: 5, window: 900 },
  signUp: { max: 10, window: 60 },
  twoFactor: { max: 30, window: 60 },
  upload: { max: 30, window: 600 },
} as const;

export const CONCURRENCY_LIMITS = {
  export: { leaseMs: 300_000, max: 1 },
  upload: { leaseMs: 300_000, max: 5 },
} as const;

const CLEANUP_MS = 24 * 60 * 60 * 1000;

const emptyState = (rule: RateLimitRule, now: number) =>
  ({
    allowed: true,
    count: 0,
    limit: rule.max,
    remaining: rule.max,
    resetAt: now + rule.window * 1000,
    retryAfter: 0,
  }) satisfies RateLimitState;

const stateFromRow = (
  row: { count: number; lastRequest: bigint | number },
  rule: RateLimitRule,
  now: number
) => {
  const windowStart = Number(row.lastRequest);
  const resetAt = windowStart + rule.window * 1000;
  const expired = windowStart <= now - rule.window * 1000;

  if (expired) {
    return emptyState(rule, now);
  }

  const { count } = row;
  const allowed = count < rule.max;

  return {
    allowed,
    count,
    limit: rule.max,
    remaining: Math.max(0, rule.max - count),
    resetAt,
    retryAfter: allowed ? 0 : Math.max(1, Math.ceil((resetAt - now) / 1000)),
  } satisfies RateLimitState;
};

export const readRateLimit = async (
  database: RateLimitDatabase,
  key: string,
  rule: RateLimitRule
) => {
  const now = Date.now();

  const plan = database.raw.sql`
    SELECT "count", "last_request" AS "lastRequest"
    FROM "rate_limits"
    WHERE "rate_key" = ${key}
  `
    .returnsRow({ count: "pg/int4@1", lastRequest: "pg/int8@1" })
    .build();

  const [row] = await database.query(plan);

  return row === undefined
    ? emptyState(rule, now)
    : stateFromRow(row, rule, now);
};

export const clearRateLimit = async (
  database: RateLimitDatabase,
  key: string
) => {
  const plan = database.raw.sql`
    DELETE FROM "rate_limits" WHERE "rate_key" = ${key}
  `
    .affectedCount()
    .build();

  await database.execute(plan);
};

export const acquireConcurrencySlot = async (
  database: RateLimitDatabase,
  key: string,
  limit: ConcurrencyLimit
) => {
  const now = Date.now();

  const trySlot: (slot: number) => Promise<ConcurrencyLease | null> = async (
    slot
  ) => {
    if (slot > limit.max) {
      return null;
    }

    const slotKey = `${key}:${slot}`;
    const expiresAt = now + limit.leaseMs;

    const plan = database.raw.sql`
      INSERT INTO "rate_limits" ("rate_key", "count", "last_request")
      VALUES (${slotKey}, 1, ${expiresAt})
      ON CONFLICT ("rate_key") DO UPDATE SET
        "count" = 1,
        "last_request" = ${expiresAt}
      WHERE "rate_limits"."last_request" <= ${now}
      RETURNING "rate_key" AS "slotKey"
    `
      .returnsRow({ slotKey: "pg/text@1" })
      .build();

    const [row] = await database.query(plan);

    if (row !== undefined) {
      return { expiresAt, key: slotKey } satisfies ConcurrencyLease;
    }

    return await trySlot(slot + 1);
  };

  return await trySlot(1);
};

export const releaseConcurrencySlot = async (
  database: RateLimitDatabase,
  lease: ConcurrencyLease
) => {
  await clearRateLimit(database, lease.key);
};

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

  const [row] = await database.query(plan);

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
