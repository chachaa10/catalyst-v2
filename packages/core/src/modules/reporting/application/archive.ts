import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type { ArchiveFilter } from "../domain/archive";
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

/** The archive lists the closed records by type and date. */
export const listArchive = Effect.fn("reporting.listArchive")(
  function* listArchive(input: { actor: Actor; filter: ArchiveFilter }) {
    yield* guard({ actor: input.actor, targetType: "archive" });
    const repository = yield* ReportingRepository;
    return yield* repository.listArchive(input.filter);
  }
);

/**
 * One archived record for the read-only panel.
 * The read writes no audit row.
 */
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
      return yield* Effect.fail(notFoundError("Archived record not found."));
    }
    return record;
  }
);
