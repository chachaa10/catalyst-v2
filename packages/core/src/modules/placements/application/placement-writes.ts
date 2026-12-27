import type { AuditInput } from "@core/modules/audit/audit.public";
import { recordAuditEvent } from "@core/modules/audit/audit.public";
import type {
  RepresentativeNoticeInput,
  StudentNoticeInput,
} from "@core/modules/notifications/notifications.public";
import {
  queueRepresentativeNotice,
  queueStudentNotice,
} from "@core/modules/notifications/notifications.public";
import { Effect } from "effect";

import type { PlacementDatabaseReason } from "./errors/database";
import type { PlacementError } from "./placement-errors";
import { placementDatabaseError } from "./placement-errors";
import { inPlacementTransaction } from "./transaction";

export interface PlacementRecordedEvents {
  readonly audits: AuditInput[];
  readonly notices: StudentNoticeInput[];
  readonly representativeNotices: RepresentativeNoticeInput[];
}

export interface PlacementWriteOutcome<A> {
  readonly auditEvents: readonly AuditInput[];
  readonly noticeEvents: readonly StudentNoticeInput[];
  readonly representativeNoticeEvents: readonly RepresentativeNoticeInput[];
  readonly value: A;
}

export const createPlacementRecordedEvents = () => {
  const audits: AuditInput[] = [];
  const notices: StudentNoticeInput[] = [];
  const representativeNotices: RepresentativeNoticeInput[] = [];

  return {
    audits,
    notices,
    representativeNotices,
  } satisfies PlacementRecordedEvents;
};

export const toPlacementWriteOutcome = <A>(
  value: A,
  events: PlacementRecordedEvents
) =>
  ({
    auditEvents: events.audits,
    noticeEvents: events.notices,
    representativeNoticeEvents: events.representativeNotices,
    value,
  }) satisfies PlacementWriteOutcome<A>;

export const commitPlacementWrite = <A, E extends PlacementError, R>(
  reason: PlacementDatabaseReason,
  effect: Effect.Effect<PlacementWriteOutcome<A>, E, R>
) =>
  inPlacementTransaction(
    reason,
    Effect.gen(function* commitPlacementWriteEffect() {
      const outcome = yield* effect;

      yield* Effect.forEach(
        outcome.auditEvents,
        (event) =>
          recordAuditEvent(event).pipe(
            Effect.mapError((cause) => placementDatabaseError(reason, cause))
          ),
        { discard: true }
      );

      yield* Effect.forEach(
        outcome.noticeEvents,
        (event) =>
          queueStudentNotice(event).pipe(
            Effect.mapError((cause) => placementDatabaseError(reason, cause))
          ),
        { discard: true }
      );

      yield* Effect.forEach(
        outcome.representativeNoticeEvents,
        (event) =>
          queueRepresentativeNotice(event).pipe(
            Effect.mapError((cause) => placementDatabaseError(reason, cause))
          ),
        { discard: true }
      );

      return outcome.value;
    })
  );
