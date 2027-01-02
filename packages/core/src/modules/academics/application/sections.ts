import type { Actor } from "@core/shared/actor";
import { pageSliceOf } from "@core/shared/page";
import { Effect } from "effect";

import type { SectionRow } from "../domain/academics";
import {
  academicsForbiddenError,
  academicsValidationError,
} from "./academics-errors";
import {
  assertAdviserScope,
  assertStudentSectionScope,
  authorizeAcademics,
} from "./authorize";
import { AcademicsRepository } from "./ports/academics-repository";
import { inAcademicsTransaction } from "./transaction";

const visibleSectionsFor = (
  repository: (typeof AcademicsRepository)["Service"],
  actor: Actor,
  rows: readonly SectionRow[]
) =>
  Effect.gen(function* visibleSectionsForEffect() {
    if (actor.role === "admin") {
      return rows;
    }

    if (actor.role === "adviser") {
      const scope = yield* repository.adviserScopeFor(actor.userId);

      return rows.filter((row) =>
        scope.some((key) => {
          if (
            key.programCode !== row.programCode ||
            key.termCode !== row.termCode
          ) {
            return false;
          }

          const sectionId = key.sectionId ?? null;

          return sectionId === null || sectionId === row.id;
        })
      );
    }

    const scope = yield* repository.studentAcademicScopeFor(actor.userId);

    return rows.filter((row) =>
      scope.some(
        (key) =>
          key.programCode === row.programCode &&
          key.termCode === row.termCode &&
          key.sectionId === row.id
      )
    );
  });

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

    if (
      input.actor.role !== "admin" &&
      input.actor.role !== "adviser" &&
      input.actor.role !== "student"
    ) {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;

    const filter: Parameters<typeof repository.listSections>[0] = {
      programCode: input.programCode.trim(),
      search: input.search.trim(),
      termCode: input.termCode.trim(),
    };

    if (input.archive !== undefined) {
      filter.archive = input.archive;
    }

    const rows = yield* repository.listSections(filter);

    return yield* visibleSectionsFor(repository, input.actor, rows);
  }
);

export const listSectionsPage = Effect.fn("academics.listSectionsPage")(
  function* listSectionsPage(input: {
    actor: Actor;
    archive?: string;
    page: number;
    programCode: string;
    search: string;
    size: number;
    termCode: string;
  }) {
    yield* authorizeAcademics({
      action: "read",
      actor: input.actor,
      resource: "section",
      targetType: "section",
    });

    if (
      input.actor.role !== "admin" &&
      input.actor.role !== "adviser" &&
      input.actor.role !== "student"
    ) {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;

    const filter: Parameters<typeof repository.listSections>[0] = {
      programCode: input.programCode.trim(),
      search: input.search.trim(),
      termCode: input.termCode.trim(),
    };

    if (input.archive !== undefined) {
      filter.archive = input.archive;
    }

    if (input.actor.role === "admin") {
      return yield* repository.listSectionsPage(filter, {
        page: input.page,
        size: input.size,
      });
    }

    const rows = yield* repository.listSections(filter);
    const visible = yield* visibleSectionsFor(repository, input.actor, rows);

    return pageSliceOf(visible, { page: input.page, size: input.size });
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

    if (
      input.actor.role !== "admin" &&
      input.actor.role !== "adviser" &&
      input.actor.role !== "student"
    ) {
      return yield* academicsForbiddenError("action_not_allowed");
    }

    const repository = yield* AcademicsRepository;
    const section = yield* repository.getSection(input.id);

    if (section === null) {
      return section;
    }

    if (input.actor.role === "admin") {
      return section;
    }

    if (input.actor.role === "adviser") {
      yield* assertAdviserScope({
        actor: input.actor,
        programCode: section.programCode,
        sectionId: section.id,
        termCode: section.termCode,
      });

      return section;
    }

    yield* assertStudentSectionScope({
      actor: input.actor,
      programCode: section.programCode,
      sectionId: section.id,
      termCode: section.termCode,
    });

    return { ...section, students: [] };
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

    if (input.actor.role === "adviser") {
      const section = yield* repository.getSection(input.id);

      if (section !== null) {
        yield* assertAdviserScope({
          actor: input.actor,
          programCode: section.programCode,
          sectionId: section.id,
          termCode: section.termCode,
        });
      }
    }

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
