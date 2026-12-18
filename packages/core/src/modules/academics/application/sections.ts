import { authorize } from "@core/modules/identity/identity.public";
import type { Actor } from "@core/shared/actor";
import { validationError } from "@core/shared/errors";
import { Effect } from "effect";

import { AcademicsRepository } from "./ports/academics-repository";

export const listSections = Effect.fn("academics.listSections")(
  function* listSections(input: {
    actor: Actor;
    archive?: string;
    programCode: string;
    search: string;
    termCode: string;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "section",
      targetType: "section",
    });
    const repository = yield* AcademicsRepository;

    const filter: Parameters<typeof repository.listSections>[0] = {
      programCode: input.programCode.trim(),
      search: input.search.trim(),
      termCode: input.termCode.trim(),
    };

    if (input.archive !== undefined) {
      filter.archive = input.archive;
    }

    return yield* repository.listSections(filter);
  }
);

export const getSection = Effect.fn("academics.getSection")(
  function* getSection(input: { actor: Actor; id: string }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "section",
      targetId: input.id,
      targetType: "section",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.getSection(input.id);
  }
);

export const createSection = Effect.fn("academics.createSection")(
  function* createSection(input: {
    actor: Actor;
    programCode: string;
    sectionLetter: string;
    termCode: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "section",
      targetType: "section",
    });

    const sectionLetter = input.sectionLetter.trim();

    if (!/^[A-Za-z]$/u.test(sectionLetter)) {
      return yield* validationError("Choose a section letter from A to Z.");
    }

    const repository = yield* AcademicsRepository;

    return yield* repository.createSection({
      actorId: input.actor.userId,
      programCode: input.programCode,
      sectionLetter,
      termCode: input.termCode,
    });
  }
);

export const updateSection = Effect.fn("academics.updateSection")(
  function* updateSection(input: { actor: Actor; code: string; id: string }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "section",
      targetId: input.id,
      targetType: "section",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.updateSection({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      code: input.code,
      id: input.id,
    });
  }
);

export const archiveSection = Effect.fn("academics.archiveSection")(
  function* archiveSection(input: {
    actor: Actor;
    id: string;
    reason: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "section",
      targetId: input.id,
      targetType: "section",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.archiveSection({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      reason: input.reason.trim(),
    });
  }
);

export const restoreSection = Effect.fn("academics.restoreSection")(
  function* restoreSection(input: {
    actor: Actor;
    id: string;
    reason: string;
  }) {
    yield* authorize({
      action: "update",
      actor: input.actor,
      resource: "section",
      targetId: input.id,
      targetType: "section",
    });
    const repository = yield* AcademicsRepository;

    return yield* repository.restoreSection({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      id: input.id,
      reason: input.reason.trim(),
    });
  }
);
