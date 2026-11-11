import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import { AcademicsRepository } from "./ports/academics-repository";

const requireAdmin = (actor: Actor) =>
  actor.role === "admin"
    ? null
    : forbiddenError("Only an admin can manage sections.");

export const listSections = Effect.fn("academics.listSections")(
  function* listSections(input: {
    actor: Actor;
    programCode: string;
    search: string;
    termCode: string;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.listSections({
      programCode: input.programCode.trim(),
      search: input.search.trim(),
      termCode: input.termCode.trim(),
    });
  }
);

export const getSection = Effect.fn("academics.getSection")(
  function* getSection(input: { actor: Actor; id: string }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.getSection(input.id);
  }
);

export const createSection = Effect.fn("academics.createSection")(
  function* createSection(input: {
    actor: Actor;
    code: string;
    programCode: string;
    termCode: string;
  }) {
    const denied = requireAdmin(input.actor);
    if (denied) {
      return yield* denied;
    }
    const repository = yield* AcademicsRepository;
    return yield* repository.createSection({
      actorId: input.actor.userId,
      code: input.code,
      programCode: input.programCode,
      termCode: input.termCode,
    });
  }
);
