import {
  termIdentityFor,
  termRangeTooShort,
} from "@core/modules/academics/domain/academics";
import type {
  TermDetail,
  TermSemester,
} from "@core/modules/academics/domain/academics";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { academicsValidationError } from "./academics-errors";
import { authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";
import { inAcademicsTransaction } from "./transaction";

const parseTermDate = (value: string) => new Date(value);

const isInvalidTermDate = (value: Date) => Number.isNaN(value.getTime());

export const listTerms = Effect.fn("academics.listTerms")(
  function* listTerms(input: {
    actor: Actor;
    archive?: string;
    search: string;
    state: string;
  }) {
    yield* authorizeAcademics({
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

export const listTermsPage = Effect.fn("academics.listTermsPage")(
  function* listTermsPage(input: {
    actor: Actor;
    archive?: string;
    page: number;
    search: string;
    size: number;
    state: string;
  }) {
    yield* authorizeAcademics({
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

    return yield* repository.listTermsPage(filter, {
      page: input.page,
      size: input.size,
    });
  }
);

export const listTermRanges = Effect.fn("academics.listTermRanges")(
  function* listTermRanges(input: { actor: Actor }) {
    yield* authorizeAcademics({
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
  yield* authorizeAcademics({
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
    yield* authorizeAcademics({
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
    yield* authorizeAcademics({
      action: "create",
      actor: input.actor,
      resource: "term",
      targetType: "term",
    });

    if (input.state !== "planned") {
      return yield* academicsValidationError("term_create_planned");
    }

    const startsAt = parseTermDate(input.startsAt);
    const endsAt = parseTermDate(input.endsAt);

    if (isInvalidTermDate(startsAt) || isInvalidTermDate(endsAt)) {
      return yield* academicsValidationError("term_dates_invalid");
    }

    if (termRangeTooShort(input.startsAt, input.endsAt)) {
      return yield* academicsValidationError("term_range_too_short");
    }

    const identity = termIdentityFor(input.startsAt, input.semester);

    if (identity === null) {
      return yield* academicsValidationError("term_dates_invalid");
    }

    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "create_term",
      repository.createTerm({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        code: identity.code,
        endsAt,
        name: identity.name,
        startsAt,
      })
    );
  }
);

export const setTermState = Effect.fn("academics.setTermState")(
  function* setTermState(input: {
    actor: Actor;
    id: string;
    note: string;
    state: string;
  }) {
    yield* authorizeAcademics({
      action: "state",
      actor: input.actor,
      resource: "term",
      targetId: input.id,
      targetType: "term",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "set_term_state",
      repository.setTermState({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        id: input.id,
        note: input.note,
        state: input.state,
      })
    );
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
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "term",
      targetId: input.id,
      targetType: "term",
    });
    const startsAt = parseTermDate(input.startsAt);
    const endsAt = parseTermDate(input.endsAt);

    if (isInvalidTermDate(startsAt) || isInvalidTermDate(endsAt)) {
      return yield* academicsValidationError("term_dates_invalid");
    }

    if (termRangeTooShort(input.startsAt, input.endsAt)) {
      return yield* academicsValidationError("term_range_too_short");
    }

    const identity = termIdentityFor(input.startsAt, input.semester);

    if (identity === null) {
      return yield* academicsValidationError("term_dates_invalid");
    }

    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "update_term",
      repository.updateTerm({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        code: identity.code,
        endsAt,
        id: input.id,
        name: identity.name,
        startsAt,
      })
    );
  }
);

export const archiveTerm = Effect.fn("academics.archiveTerm")(
  function* archiveTerm(input: { actor: Actor; id: string; reason: string }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "term",
      targetId: input.id,
      targetType: "term",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "archive_term",
      repository.archiveTerm({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        id: input.id,
        reason: input.reason.trim(),
      })
    );
  }
);

export const restoreTerm = Effect.fn("academics.restoreTerm")(
  function* restoreTerm(input: { actor: Actor; id: string; reason: string }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "term",
      targetId: input.id,
      targetType: "term",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "restore_term",
      repository.restoreTerm({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        id: input.id,
        reason: input.reason.trim(),
      })
    );
  }
);
