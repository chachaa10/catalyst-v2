import type {
  ArchiveFilter,
  ArchivePagination,
} from "@core/modules/reporting/domain/archive";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { ReportingRepository } from "./ports/reporting-repository";
import { reportingNotFoundError } from "./reporting-errors";
import { recordReportingAudits } from "./reporting-events";
import { inReportingTransaction, authorizeReporting } from "./transaction";

const guard = (input: {
  actor: Actor;
  targetId?: string | null;
  targetType: string;
}) =>
  authorizeReporting({
    action: "read",
    actor: input.actor,
    resource: "archive",
    targetId: input.targetId ?? null,
    targetType: input.targetType,
  });

export const listArchive = Effect.fn("reporting.listArchive")(
  function* listArchive(input: {
    actor: Actor;
    filter: ArchiveFilter;
    pagination?: ArchivePagination;
  }) {
    yield* guard({ actor: input.actor, targetType: "archive" });
    const repository = yield* ReportingRepository;

    return yield* repository.listArchive(input.filter, input.pagination);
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
      return yield* reportingNotFoundError("archived_record_not_found");
    }

    return record;
  }
);

export const restoreArchive = Effect.fn("reporting.restoreArchive")(
  function* restoreArchive(input: {
    actor: Actor;
    type: string;
    id: string;
    archivedAt: string;
  }) {
    yield* authorizeReporting({
      action: "restore",
      resource: "archive",
      actor: input.actor,
      targetId: input.id,
      targetType: input.type,
    });
    const repository = yield* ReportingRepository;

    return yield* inReportingTransaction(
      "archive_audit",
      Effect.gen(function* restoreAndAudit() {
        const event = yield* repository.restoreArchive({
          actorId: input.actor.userId,
          type: input.type,
          id: input.id,
          archivedAt: input.archivedAt,
        });

        if (!event) {
          return yield* reportingNotFoundError("archived_record_not_found");
        }

        yield* recordReportingAudits([event], "archive_audit");

        return { id: input.id };
      })
    );
  }
);
