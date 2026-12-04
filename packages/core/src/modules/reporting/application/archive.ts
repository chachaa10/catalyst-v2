import { authorize } from "@core/modules/identity/identity.public";
import type { ArchiveFilter } from "@core/modules/reporting/domain/archive";
import type { Actor } from "@core/shared/actor";
import { notFoundError } from "@core/shared/errors";
import { Effect } from "effect";

import { ReportingRepository } from "./ports/reporting-repository";

const guard = (input: {
  actor: Actor;
  targetId?: string | null;
  targetType: string;
}) =>
  authorize({
    action: "read",
    actor: input.actor,
    resource: "archive",
    targetId: input.targetId ?? null,
    targetType: input.targetType,
  });

export const listArchive = Effect.fn("reporting.listArchive")(
  function* listArchive(input: { actor: Actor; filter: ArchiveFilter }) {
    yield* guard({ actor: input.actor, targetType: "archive" });
    const repository = yield* ReportingRepository;

    return yield* repository.listArchive(input.filter);
  }
);

export const readArchiveRecord = Effect.fn("reporting.readArchiveRecord")(
  function* readArchiveRecord(input: {
    actor: Actor;
    id: string;
    type: string;
  }) {
    yield* guard({
      actor: input.actor,
      targetId: input.id,
      targetType: input.type,
    });
    const repository = yield* ReportingRepository;

    const record = yield* repository.readArchiveRecord({
      id: input.id,
      type: input.type,
    });

    if (!record) {
      return yield* notFoundError("Archived record not found.");
    }

    return record;
  }
);
