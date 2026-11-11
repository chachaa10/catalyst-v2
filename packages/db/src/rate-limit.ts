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
  $queryRaw: <T = unknown>(
    query: TemplateStringsArray,
    ...values: unknown[]
  ) => Promise<T>;
}

/**
 * Shared request budgets.
 *
 * The `ai` and `api` rules apply to the HTTP hook. The `auth` rule applies to
 * Better Auth. The windows are in seconds.
 */
export const RATE_LIMITS = {
  ai: { max: 6, window: 60 },
  api: { max: 100, window: 60 },
  auth: { max: 10, window: 60 },
} as const;

const CLEANUP_MS = 24 * 60 * 60 * 1000;

/**
 * Consume one request from a fixed-window counter.
 *
 * The upsert is atomic. A row that is older than the window resets its count.
 * The same statement removes a row that is older than one day.
 */
export const consumeRateLimit = async (
  database: RateLimitDatabase,
  key: string,
  rule: RateLimitRule
): Promise<RateLimitState> => {
  const now = Date.now();
  const cutoff = now - rule.window * 1000;
  const expiry = now - CLEANUP_MS;
  const rows = await database.$queryRaw<
    { count: number; lastRequest: bigint }[]
  >`
    WITH expired AS (
      DELETE FROM "rate_limit" WHERE "last_request" < ${expiry}
    )
    INSERT INTO "rate_limit" ("key", "count", "last_request")
    VALUES (${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "rate_limit"."last_request" <= ${cutoff} THEN 1
        WHEN "rate_limit"."count" <= ${rule.max} THEN "rate_limit"."count" + 1
        ELSE "rate_limit"."count"
      END,
      "last_request" = CASE
        WHEN "rate_limit"."last_request" <= ${cutoff} THEN ${now}
        ELSE "rate_limit"."last_request"
      END
    RETURNING "count", "last_request" AS "lastRequest"
  `;

  const [row] = rows;
  if (!row) {
    throw new Error("The rate limit counter did not return a row.");
  }

  const count = Number(row.count);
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
