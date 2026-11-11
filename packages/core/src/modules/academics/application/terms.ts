import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError, validationError } from "../../../shared/errors";
import { AcademicsRepository } from "./ports/academics-repository";

const requireAdmin = (actor: Actor) =>
  actor.role === "admin"
    ? null
    : forbiddenError("Only an admin can manage terms.");

export const listTerms = Effect.fn("academics.listTerms")(
  function* listTerms(input: { actor: Actor; search: string; state: string }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.listTerms({
      search: input.search.trim(),
      state: input.state,
    });
  }
);

export const getTerm = Effect.fn("academics.getTerm")(function* getTerm(input: {
  actor: Actor;
  id: string;
}) {
  const denied = requireAdmin(input.actor);
  if (denied) {
    return yield* denied;
  }
  const repository = yield* AcademicsRepository;
  return yield* repository.getTerm(input.id);
});

export const getActiveTerm = Effect.fn("academics.getActiveTerm")(
  function* getActiveTerm(input: { actor: Actor }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.findActiveTerm();
  }
);

export const createTerm = Effect.fn("academics.createTerm")(
  function* createTerm(input: {
    actor: Actor;
    code: string;
    endsAt: string;
    name: string;
    startsAt: string;
    state: string;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      return yield* validationError("Enter valid start and end dates.");
    }
    if (startsAt >= endsAt) {
      return yield* validationError("The end date is after the start date.");
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.createTerm({
      actorId: input.actor.userId,
      code: input.code,
      endsAt,
      name: input.name,
      startsAt,
      state: input.state,
    });
  }
);

export const setTermState = Effect.fn("academics.setTermState")(
  function* setTermState(input: {
    actor: Actor;
    id: string;
    note: string;
    state: string;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.setTermState({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      note: input.note,
      state: input.state,
    });
  }
);
