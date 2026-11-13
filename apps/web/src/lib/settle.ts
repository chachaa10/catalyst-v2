export type Settled<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: unknown };

/**
 * Resolve a promise without try and catch.
 * Use this in browser code and at third-party promise boundaries.
 */
export const settle = async <T>(
  run: () => Promise<T>
): Promise<Settled<T>> => {
  const [outcome] = await Promise.allSettled([Promise.resolve().then(run)]);

  if (outcome.status === "fulfilled") {
    return { ok: true, value: outcome.value };
  }

  return { error: outcome.reason, ok: false };
};
