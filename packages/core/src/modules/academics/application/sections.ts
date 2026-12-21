import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { academicsValidationError } from "./academics-errors";
import { authorizeAcademics } from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";
import { inAcademicsTransaction } from "./transaction";

export const listSections = Effect.fn("academics.listSections")(
  function* listSections(input: {
    actor: Actor;
    archive?: string;
    programCode: string;
    search: string;
    termCode: string;
  }) {
    yield* authorizeAcademics({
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
    yield* authorizeAcademics({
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
    yield* authorizeAcademics({
      action: "create",
      actor: input.actor,
      resource: "section",
      targetType: "section",
    });

    const sectionLetter = input.sectionLetter.trim();

    if (!/^[A-Za-z]$/u.test(sectionLetter)) {
      return yield* academicsValidationError("section_letter_invalid");
    }

    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "create_section",
      repository.createSection({
        actorId: input.actor.userId,
        programCode: input.programCode,
        sectionLetter,
        termCode: input.termCode,
      })
    );
  }
);

export const updateSection = Effect.fn("academics.updateSection")(
  function* updateSection(input: { actor: Actor; code: string; id: string }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "section",
      targetId: input.id,
      targetType: "section",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "update_section",
      repository.updateSection({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        code: input.code,
        id: input.id,
      })
    );
  }
);

export const archiveSection = Effect.fn("academics.archiveSection")(
  function* archiveSection(input: {
    actor: Actor;
    id: string;
    reason: string;
  }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "section",
      targetId: input.id,
      targetType: "section",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "archive_section",
      repository.archiveSection({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        id: input.id,
        reason: input.reason.trim(),
      })
    );
  }
);

export const restoreSection = Effect.fn("academics.restoreSection")(
  function* restoreSection(input: {
    actor: Actor;
    id: string;
    reason: string;
  }) {
    yield* authorizeAcademics({
      action: "update",
      actor: input.actor,
      resource: "section",
      targetId: input.id,
      targetType: "section",
    });
    const repository = yield* AcademicsRepository;

    return yield* inAcademicsTransaction(
      "restore_section",
      repository.restoreSection({
        actorId: input.actor.userId,
        actorRole: input.actor.role,
        id: input.id,
        reason: input.reason.trim(),
      })
    );
  }
);
