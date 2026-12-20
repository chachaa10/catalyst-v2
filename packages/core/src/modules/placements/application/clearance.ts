import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { authorizePlacement as authorize } from "./placement-authorize";
import { placementValidationError } from "./placement-errors";
import type {
  ClearanceEvidenceInput,
  OutsideHostInput,
} from "./ports/placement-workflow-repository";
import { PlacementWorkflowRepository } from "./ports/placement-workflow-repository";
import { inPlacementTransaction } from "./transaction";

const isRevisionCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

const trimmedOrNull = (value: string | null | undefined) => {
  const trimmed = value?.trim();

  return trimmed === undefined || trimmed === "" ? null : trimmed;
};

export const requestClearance = Effect.fn("placements.requestClearance")(
  function* requestClearance(input: {
    actor: Actor;
    applicationId?: string | null;
    evidence: readonly ClearanceEvidenceInput[];
    outsideHost?: OutsideHostInput | null;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "clearance_folder",
      targetId: input.applicationId ?? null,
      targetType: "clearance_submission",
    });
    const applicationId = trimmedOrNull(input.applicationId);
    const outsideHost = input.outsideHost ?? null;

    if (applicationId !== null && outsideHost !== null) {
      return yield* placementValidationError("clearance_route_conflict");
    }

    if (applicationId === null && outsideHost === null) {
      return yield* placementValidationError("clearance_route_missing");
    }

    if (
      outsideHost !== null &&
      (outsideHost.name.trim().length === 0 ||
        outsideHost.address.trim().length === 0)
    ) {
      return yield* placementValidationError("clearance_outside_host_required");
    }

    const repository = yield* PlacementWorkflowRepository;

    return yield* inPlacementTransaction(
      "submit_folder",
      repository.requestClearance({
        actorId: input.actor.userId,
        applicationId,
        evidence: input.evidence,
        outsideHost:
          outsideHost === null
            ? null
            : {
                address: outsideHost.address.trim(),
                name: outsideHost.name.trim(),
              },
      })
    );
  }
);

export const decideClearance = Effect.fn("placements.decideClearance")(
  function* decideClearance(input: {
    actor: Actor;
    clearanceId: string;
    decision: "clear" | "return";
    endsAt?: string | null;

    expectedRevision?: number | null;
    reason?: string | null;
    startsAt?: string | null;
    supervisorName?: string | null;
  }) {
    yield* authorize({
      action: "decide",
      actor: input.actor,
      resource: "clearance_folder",
      targetId: input.clearanceId,
      targetType: "clearance_submission",
    });

    if (!isRevisionCount(input.expectedRevision)) {
      return yield* placementValidationError(
        "clearance_expected_revision_invalid"
      );
    }

    const repository = yield* PlacementWorkflowRepository;

    return yield* inPlacementTransaction(
      "save_folder_check",
      repository.decideClearance({
        actor: input.actor,
        clearanceId: input.clearanceId,
        decision: input.decision,
        endsAt: trimmedOrNull(input.endsAt),
        expectedRevision: input.expectedRevision,
        reason: input.reason?.trim() ?? "",
        startsAt: trimmedOrNull(input.startsAt),
        supervisorName: input.supervisorName?.trim() ?? "",
      })
    );
  }
);

export const listClearances = Effect.fn("placements.listClearances")(
  function* listClearances(input: {
    actor: Actor;
    status?: "pending" | "cleared" | "cancelled";
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "clearance_folder",
      targetType: "clearance_submission",
    });
    const repository = yield* PlacementWorkflowRepository;

    const query: Parameters<typeof repository.listClearances>[0] = {
      actor: input.actor,
    };

    if (input.status !== undefined) {
      query.status = input.status;
    }

    return yield* repository.listClearances(query);
  }
);
