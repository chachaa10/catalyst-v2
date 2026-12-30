import {
  evidenceLimit,
  registerEvidence,
} from "@core/modules/documents/documents.public";
import { placementIsClosed } from "@core/modules/ojt-records/domain/work-eligibility";
import { pefStepSchema } from "@core/modules/ojt-records/work-records.contract";
import type { PefStep } from "@core/modules/ojt-records/work-records.contract";
import type { Actor } from "@core/shared/actor";
import { Effect, Schema } from "effect";

import { recordOjtAudits, queueOjtStudentNotices } from "./ojt-event-recording";
import { authorizeOjtRecords as authorize } from "./ojt-records-authorize";
import {
  ojtRecordsDatabaseError,
  ojtRecordsForbiddenError,
  ojtRecordsNotFoundError,
  ojtRecordsValidationError,
  ojtRecordsConflictError,
} from "./ojt-records-errors";
import type { WorkPlacementContext } from "./ports/work-records-repository";
import { WorkRecordsRepository } from "./ports/work-records-repository";
import { inOjtRecordsTransaction } from "./transaction";
import { readWorkCreditSummary } from "./work-records";
import { loadWorkPlacement } from "./work-records-auth";

interface Scope {
  actor: Actor;
  placementId: string;
}

type PefCommand =
  | { kind: "sign" }
  | { kind: "upload"; storageKey: string; sizeBytes: number }
  | { kind: "return"; feedback: string }
  | { kind: "score"; score: number; signed: boolean };

const loadPef = Effect.fn("ojt-records.loadPef")(function* loadPef(
  input: Scope & { scanId?: string }
) {
  yield* authorize({
    actor: input.actor,
    resource: "evaluation",
    action: "read",
    targetType: "placement",
    targetId: input.placementId,
  });

  if (input.actor.role !== "adviser" && input.actor.role !== "student") {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  const credit = yield* readWorkCreditSummary(input);
  const repository = yield* WorkRecordsRepository;
  const placement = yield* loadWorkPlacement(repository, input.placementId);

  const entries = yield* repository.pefHistory(
    placement.placementId,
    input.scanId
  );

  return { credit, placement, entries };
});

const transitions = (step: PefStep) => ({
  canSign: step === "pending",
  canUpload: step === "sign" || step === "return",
  canReturn: step === "upload",
  canScore: step === "upload" || step === "score",
});

export const readPef = Effect.fn("ojt-records.readPef")(function* readPef(
  input: Scope & { historyPage?: number }
) {
  const { credit, placement, entries } = yield* loadPef(input);
  const [latest] = entries;

  const repository = yield* WorkRecordsRepository;
  const historyPage = Math.min(100_000, Math.max(1, input.historyPage ?? 1));

  const scans = yield* repository.pefHistory(
    placement.placementId,
    undefined,
    (historyPage - 1) * 25
  );

  const step = latest?.kind ?? "pending";

  if (!Schema.is(pefStepSchema)(step)) {
    return yield* ojtRecordsValidationError("pef_invalid");
  }

  return {
    limitMb: yield* evidenceLimit("other"),
    ...transitions(step),
    studentName: placement.studentName,
    eligible: credit.pefUnlocked,
    closed: placementIsClosed(placement.status),
    version: latest?.id ?? "",
    step,
    score: latest?.score ?? null,
    feedback: latest?.feedback ?? null,
    historyPage,
    hasOlder: scans.length > 25,
    scans: scans
      .slice(0, 25)
      .map((entry) => ({ id: entry.id, createdAt: entry.createdAt })),
  };
});

export const openPefScan = Effect.fn("ojt-records.openPefScan")(
  function* openPefScan(input: Scope & { scanId: string }) {
    yield* authorize({
      actor: input.actor,
      action: "download",
      resource: "document",
      targetId: input.placementId,
      targetType: "placement",
    });

    if (input.actor.role !== "adviser" && input.actor.role !== "student") {
      return yield* ojtRecordsForbiddenError("action_not_allowed");
    }

    if (!Schema.is(Schema.String.check(Schema.isUUID()))(input.scanId)) {
      return yield* ojtRecordsNotFoundError("submission");
    }

    const { entries } = yield* loadPef(input);

    const scan = entries.find(
      (entry) => entry.id === input.scanId && entry.kind === "upload"
    );

    if (!scan || scan.storageKey === null) {
      return yield* ojtRecordsNotFoundError("submission");
    }

    yield* recordOjtAudits(
      [
        {
          action: "placement.pef_download",
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          metadata: { version: scan.id },
          outcome: "done",
          targetId: input.placementId,
          targetType: "placement",
        },
      ],
      "read_work_records"
    );

    return scan.storageKey;
  }
);

const scoreSchema = Schema.Number.check(
  Schema.isInt(),
  Schema.isBetween({ minimum: 0, maximum: 100 })
);

const allowsPef = (step: string, command: PefCommand) => {
  if (!Schema.is(pefStepSchema)(step)) {
    return false;
  }

  const allowed = transitions(step);

  switch (command.kind) {
    case "sign": {
      return allowed.canSign;
    }

    case "upload": {
      return allowed.canUpload && command.storageKey.startsWith("pef/");
    }

    case "return": {
      return (
        allowed.canReturn &&
        command.feedback.trim().length >= 5 &&
        command.feedback.length <= 2000
      );
    }

    case "score": {
      return (
        allowed.canScore &&
        command.signed &&
        Schema.is(scoreSchema)(command.score)
      );
    }

    default: {
      return false;
    }
  }
};

const notifyPef = Effect.fn("ojt-records.notifyPef")(function* notifyPef(
  placement: WorkPlacementContext,
  command: PefCommand,
  id: string
) {
  const repository = yield* WorkRecordsRepository;

  if (command.kind === "upload") {
    const { adviserId } = placement;

    if (
      adviserId === null ||
      !(yield* repository.hasActiveAdviserAssignment({
        adviserId,
        programId: placement.programId,
        sectionId: placement.sectionId,
        termId: placement.termId,
      }))
    ) {
      return yield* ojtRecordsConflictError("recording_blocked");
    }

    const email = yield* repository.pefAdviserEmail(adviserId);

    if (email === null) {
      return yield* ojtRecordsConflictError("recording_blocked");
    }

    return yield* queueOjtStudentNotices(
      [
        {
          relatedId: placement.slug,
          relatedType: "placement",
          dedupeKey: `pef-upload:${id}`,
          recipient: { userId: adviserId, email },
          template: "adviser_pef_submitted",
          variables: {},
        },
      ],
      "record_pef"
    );
  }

  return yield* queueOjtStudentNotices(
    [
      {
        relatedId: placement.slug,
        relatedType: "placement",
        dedupeKey: `pef-event:${id}`,
        recipient: {
          userId: placement.studentId,
          email: placement.studentEmail,
        },
        template: "student_pef_updated",
        variables: {},
      },
    ],
    "record_pef"
  );
});

export const recordPef = Effect.fn("ojt-records.recordPef")(function* recordPef(
  input: Scope & { version: string; command: PefCommand }
) {
  const { actor, command } = input;

  if (actor.role !== (command.kind === "upload" ? "student" : "adviser")) {
    return yield* ojtRecordsForbiddenError("action_not_allowed");
  }

  yield* authorize({
    actor,
    targetType: "placement",
    targetId: input.placementId,
    ...(command.kind === "upload"
      ? { resource: "document" as const, action: "upload" as const }
      : { resource: "evaluation" as const, action: "create" as const }),
  });

  return yield* inOjtRecordsTransaction(
    "record_pef",
    Effect.gen(function* savePef() {
      const repository = yield* WorkRecordsRepository;
      yield* repository.lockPef(input.placementId.trim());
      const { credit, placement, entries } = yield* loadPef(input);

      if (placementIsClosed(placement.status) || !credit.pefUnlocked) {
        return yield* ojtRecordsConflictError("recording_blocked");
      }

      const [previous] = entries;

      if (
        (previous?.id ?? "") !== input.version ||
        !allowsPef(previous?.kind ?? "pending", command)
      ) {
        return yield* ojtRecordsValidationError("pef_invalid");
      }

      let fileSlug: string | null = null;

      if (command.kind === "upload") {
        fileSlug = yield* registerEvidence({
          actor,
          placementId: placement.slug,
          type: "other",
          fileName: "Evaluation.pdf",
          storageKey: command.storageKey,
          sizeBytes: command.sizeBytes,
        }).pipe(
          Effect.mapError((cause) =>
            ojtRecordsDatabaseError("record_pef", cause)
          )
        );
      }

      const entry = {
        fileSlug,
        kind: command.kind,
        score: command.kind === "score" ? command.score : null,
        storageKey: command.kind === "upload" ? command.storageKey : null,
        feedback: command.kind === "return" ? command.feedback.trim() : null,
      };

      const id = yield* repository.appendPef(placement.placementId, entry);
      yield* recordOjtAudits(
        [
          {
            action: `placement.pef_${command.kind}`,
            actorId: actor.userId,
            actorRole: actor.role,
            metadata: { version: id },
            outcome: "done",
            targetId: placement.slug,
            targetType: "placement",
          },
        ],
        "record_pef"
      );

      yield* notifyPef(placement, command, id);

      return { previousScore: previous?.score ?? null, score: entry.score };
    })
  );
});
