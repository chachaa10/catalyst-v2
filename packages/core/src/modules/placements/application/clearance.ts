import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type {
  ClearanceEvidenceInput,
  OutsideHostInput,
} from "./ports/placement-workflow-repository";
import { PlacementWorkflowRepository } from "./ports/placement-workflow-repository";

/** A revision is a positive whole count. A caller can leave it out. */
const isRevisionCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

/**
 * The student asks for the initial folder check.
 * A portal offer and an outside company lead to the same check.
 */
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
    const outsideHost = input.outsideHost ?? null;
    if (input.applicationId && outsideHost) {
      return yield* validationError(
        "Choose a Catalyst offer or an outside company, not both."
      );
    }
    if (!input.applicationId && !outsideHost) {
      return yield* validationError(
        "Choose the accepted offer or enter the outside company."
      );
    }
    if (
      outsideHost &&
      (outsideHost.name.trim().length === 0 ||
        outsideHost.address.trim().length === 0)
    ) {
      return yield* validationError(
        "Enter the outside company name and address."
      );
    }
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.requestClearance({
      actorId: input.actor.userId,
      applicationId: input.applicationId?.trim() || null,
      evidence: input.evidence,
      outsideHost: outsideHost
        ? {
            address: outsideHost.address.trim(),
            name: outsideHost.name.trim(),
          }
        : null,
    });
  }
);

/**
 * The adviser clears the student to start, or returns the full folder.
 * The decision names the copy that the screen read. A decision that carries no
 * revision names no copy, so it is refused before any state changes.
 */
export const decideClearance = Effect.fn("placements.decideClearance")(
  function* decideClearance(input: {
    actor: Actor;
    clearanceId: string;
    decision: "clear" | "return";
    endsAt?: string | null;
    /**
     * The revision that the adviser read. A form or a screen can leave it out,
     * so the value is checked here, and the repository only sees a whole count.
     */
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
      return yield* validationError(
        "Reload the folder. The decision needs the copy that waits for a check."
      );
    }
    const repository = yield* PlacementWorkflowRepository;
    return yield* repository.decideClearance({
      actor: input.actor,
      clearanceId: input.clearanceId,
      decision: input.decision,
      endsAt: input.endsAt?.trim() || null,
      expectedRevision: input.expectedRevision,
      reason: input.reason?.trim() ?? "",
      startsAt: input.startsAt?.trim() || null,
      supervisorName: input.supervisorName?.trim() ?? "",
    });
  }
);

/** The adviser queue and the student folder list. */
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
    return yield* repository.listClearances({
      actor: input.actor,
      status: input.status,
    });
  }
);
