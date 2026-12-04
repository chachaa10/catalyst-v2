export type Settled<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: unknown };

export const settle = async <T>(run: () => Promise<T>) => {
  const [outcome] = await Promise.allSettled([Promise.resolve().then(run)]);

  if (outcome.status === "fulfilled") {
    return { ok: true, value: outcome.value } satisfies Settled<T>;
  }

  const reason: unknown = outcome.reason;

  return { error: reason, ok: false } satisfies Settled<T>;
};
