import {
  termIdentityFor,
  termRangeTooShort,
  termRangeTooShortMessage,
} from "@core/modules/academics/domain/academics";
import type {
  TermDetail,
  TermSemester,
} from "@core/modules/academics/domain/academics";
import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { AcademicsRepository } from "./ports/academics-repository";

const parseTermDate = (value: string) => new Date(value);

const isInvalidTermDate = (value: Date) => Number.isNaN(value.getTime());

export const listTerms = Effect.fn("academics.listTerms")(
  function* listTerms(input: {
    actor: Actor;
    archive?: string;
    search: string;
    state: string;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "term",
      targetType: "term",
    });
    const repository = yield* AcademicsRepository;

    const filter: Parameters<typeof repository.listTerms>[0] = {
      search: input.search.trim(),
      state: input.state,
    };

    if (input.archive !== undefined) {
      filter.archive = input.archive;
    }

    return yield* repository.listTerms(filter);
  }
);

export const listTermRanges = Effect.fn("academics.listTermRanges")(
  function* listTermRanges(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "term",
      targetType: "term",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.listTermRanges;
  }
);

export const getTerm = Effect.fn("academics.getTerm")(function* getTerm(input: {
  actor: Actor;
  id: string;
}) {
  yield* authorize({
    action: "read",
    actor: input.actor,
    resource: "term",
    targetId: input.id,
    targetType: "term",
  });
  const repository = yield* AcademicsRepository;

  return yield* repository.getTerm(input.id);
});

export const getActiveTerm = Effect.fn("academics.getActiveTerm")(
  function* getActiveTerm(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "term",
      targetType: "term",
    });
    const repository = yield* AcademicsRepository;

    const active: TermDetail | null = yield* repository.findActiveTerm;

    return active satisfies TermDetail | null;
  }
);

export const createTerm = Effect.fn("academics.createTerm")(
  function* createTerm(input: {
    actor: Actor;
    endsAt: string;
    semester: TermSemester;
    startsAt: string;
    state: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "term",
      targetType: "term",
    });
    const startsAt = parseTermDate(input.startsAt);
    const endsAt = parseTermDate(input.endsAt);

    if (isInvalidTermDate(startsAt) || isInvalidTermDate(endsAt)) {
      return yield* validationError("Enter valid start and end dates.");
    }

    if (termRangeTooShort(input.startsAt, input.endsAt)) {
      return yield* validationError(termRangeTooShortMessage);
    }

    const identity = termIdentityFor(input.startsAt, input.semester);

    if (identity === null) {
      return yield* validationError("Enter valid start and end dates.");
    }

    const repository = yield* AcademicsRepository;

    return yield* repository.createTerm({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      code: identity.code,
      endsAt,
      name: identity.name,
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
    yield* authorize({
      action: "state",
      actor: input.actor,
      resource: "term",
      targetId: input.id,
      targetType: "term",
    });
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

export const updateTerm = Effect.fn("academics.updateTerm")(
  function* updateTerm(input: {
    actor: Actor;
    endsAt: string;
    id: string;
    semester: TermSemester;
    startsAt: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "term",
      targetId: input.id,
      targetType: "term",
    });
    const startsAt = parseTermDate(input.startsAt);
    const endsAt = parseTermDate(input.endsAt);

    if (isInvalidTermDate(startsAt) || isInvalidTermDate(endsAt)) {
      return yield* validationError("Enter valid start and end dates.");
    }

    if (termRangeTooShort(input.startsAt, input.endsAt)) {
      return yield* validationError(termRangeTooShortMessage);
    }

    const identity = termIdentityFor(input.startsAt, input.semester);

    if (identity === null) {
      return yield* validationError("Enter valid start and end dates.");
    }

    const repository = yield* AcademicsRepository;

    return yield* repository.updateTerm({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      code: identity.code,
      endsAt,
      id: input.id,
      name: identity.name,
      startsAt,
    });
  }
);

export const archiveTerm = Effect.fn("academics.archiveTerm")(
  function* archiveTerm(input: { actor: Actor; id: string; reason: string }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "term",
      targetId: input.id,
      targetType: "term",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.archiveTerm({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      reason: input.reason.trim(),
    });
  }
);

export const restoreTerm = Effect.fn("academics.restoreTerm")(
  function* restoreTerm(input: { actor: Actor; id: string; reason: string }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "term",
      targetId: input.id,
      targetType: "term",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.restoreTerm({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      reason: input.reason.trim(),
    });
  }
);
