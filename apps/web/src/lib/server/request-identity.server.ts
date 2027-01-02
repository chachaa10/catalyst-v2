import { AsyncLocalStorage } from "node:async_hooks";

import { getActor, termsAcknowledgement } from "@catalyst-v2/core/identity";
import type { Actor, TermsAcknowledgement } from "@catalyst-v2/core/identity";

import { settle } from "#lib/settle.ts";

import { runServerEffect } from "./effect-result.server";
import type { ServerEffectResult } from "./effect-result.server";

type Session = App.Locals["session"];

type SuccessResult<A> = Extract<ServerEffectResult<A>, { readonly ok: true }>;

interface ValueSlot<T> {
  pending?: Promise<T>;
  resolved?: { readonly value: T };
}

interface ResultSlot<T> {
  pending?: Promise<ServerEffectResult<T>>;
  result?: SuccessResult<T>;
}

interface RequestIdentityContext {
  readonly actors: Map<string, ResultSlot<Actor | null>>;
  readonly sessions: Map<string, ValueSlot<Session>>;
  readonly terms: Map<string, ResultSlot<TermsAcknowledgement>>;
}

const requestIdentity = new AsyncLocalStorage<RequestIdentityContext>();

const createContext = () => {
  const context: RequestIdentityContext = {
    actors: new Map(),
    sessions: new Map(),
    terms: new Map(),
  };

  return context;
};

export const withRequestIdentity = async <A>(use: () => Promise<A>) =>
  await requestIdentity.run(createContext(), use);

const loadValue = async <T>(
  slots: Map<string, ValueSlot<T>>,
  key: string,
  load: () => Promise<T>
) => {
  const existing = slots.get(key);

  if (existing?.resolved !== undefined) {
    return existing.resolved.value;
  }

  if (existing?.pending !== undefined) {
    return await existing.pending;
  }

  const slot: ValueSlot<T> = {};

  const pending = (async () => {
    const outcome = await settle(load);

    if (!outcome.ok) {
      if (slots.get(key) === slot) {
        slots.delete(key);
      }

      throw outcome.error;
    }

    if (slots.get(key) === slot) {
      slots.set(key, { resolved: { value: outcome.value } });
    }

    return outcome.value;
  })();

  slot.pending = pending;
  slots.set(key, slot);

  return await pending;
};

const loadResult = async <T>(
  slots: Map<string, ResultSlot<T>>,
  key: string,
  load: () => Promise<ServerEffectResult<T>>
) => {
  const existing = slots.get(key);

  if (existing?.result !== undefined) {
    return existing.result;
  }

  if (existing?.pending !== undefined) {
    return await existing.pending;
  }

  const slot: ResultSlot<T> = {};

  const pending = (async () => {
    const outcome = await settle(load);

    if (!outcome.ok) {
      if (slots.get(key) === slot) {
        slots.delete(key);
      }

      throw outcome.error;
    }

    const result = outcome.value;

    if (result.ok) {
      if (slots.get(key) === slot) {
        slots.set(key, { result });
      }
    } else if (slots.get(key) === slot) {
      slots.delete(key);
    }

    return result;
  })();

  slot.pending = pending;
  slots.set(key, slot);

  return await pending;
};

const sessionKey = (headers: Headers) => headers.get("cookie") ?? "";

const termsKey = (userId: string | null) =>
  userId === null ? "anonymous" : `user:${userId}`;

export const resolveRequestSession = async (
  headers: Headers,
  load: () => Promise<Session>
) => {
  const context = requestIdentity.getStore();

  if (context === undefined) {
    return await load();
  }

  return await loadValue(context.sessions, sessionKey(headers), load);
};

export const loadRequestActor = async (userId: string) => {
  const context = requestIdentity.getStore();

  if (context === undefined) {
    return await runServerEffect(getActor({ userId }));
  }

  return await loadResult(
    context.actors,
    userId,
    async () => await runServerEffect(getActor({ userId }))
  );
};

export const loadRequestTerms = async (userId: string | null) => {
  const context = requestIdentity.getStore();

  if (context === undefined) {
    return await runServerEffect(termsAcknowledgement(userId));
  }

  return await loadResult(
    context.terms,
    termsKey(userId),
    async () => await runServerEffect(termsAcknowledgement(userId))
  );
};

export const invalidateRequestTerms = (userId: string) => {
  requestIdentity.getStore()?.terms.delete(termsKey(userId));
};
