import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type {
  DataRequestDecision,
  DataRequestStatus,
  DataRequestType,
} from "../domain/data-request";
import {
  dataRequestReasonMaxLength,
  dataRequestReasonMinLength,
  dataRequestSchoolDayLimit,
  isDataRequestDecision,
  isDataRequestStatus,
  isDataRequestType,
} from "../domain/data-request";
import { ReportingRepository } from "./ports/reporting-repository";

const detailsMinLength = 10;
const detailsMaxLength = 2000;
const actionTakenMinLength = 3;
const actionTakenMaxLength = 200;

/** The student sends a request from the own record. */
export const submitDataRequest = Effect.fn("reporting.submitDataRequest")(
  function* submitDataRequest(input: {
    actor: Actor;
    details: string;
    now: Date;
    type: string;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "data_request",
      targetType: "data_request",
    });
    if (!isDataRequestType(input.type)) {
      return yield* Effect.fail(validationError("Choose a request type."));
    }
    const details = input.details.trim();
    if (details.length < detailsMinLength) {
      return yield* Effect.fail(
        validationError("Add at least 10 characters of detail.")
      );
    }
    if (details.length > detailsMaxLength) {
      return yield* Effect.fail(
        validationError("Keep the detail to 2000 characters.")
      );
    }
    const repository = yield* ReportingRepository;
    return yield* repository.submitDataRequest({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      details,
      now: input.now,
      type: input.type as DataRequestType,
    });
  }
);

export const listDataRequests = Effect.fn("reporting.listDataRequests")(
  function* listDataRequests(input: {
    actor: Actor;
    now: Date;
    status?: string | null;
  }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "data_request",
      targetType: "data_request",
    });
    const status: DataRequestStatus | null =
      input.status && isDataRequestStatus(input.status) ? input.status : null;
    const repository = yield* ReportingRepository;
    return yield* repository.listDataRequests({ now: input.now, status });
  }
);

export const listOwnDataRequests = Effect.fn("reporting.listOwnDataRequests")(
  function* listOwnDataRequests(input: { actor: Actor; now: Date }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "data_request",
      targetType: "data_request",
    });
    const repository = yield* ReportingRepository;
    return yield* repository.listDataRequestsForActor({
      actorId: input.actor.userId,
      now: input.now,
    });
  }
);

/**
 * The admin decides with a reason and the action taken.
 * The decision writes one audit row in the same transaction.
 */
export const decideDataRequest = Effect.fn("reporting.decideDataRequest")(
  function* decideDataRequest(input: {
    actionTaken: string;
    actor: Actor;
    decision: string;
    id: string;
    now: Date;
    reason: string;
  }) {
    yield* authorize({
      action: "decide",
      actor: input.actor,
      resource: "data_request",
      targetId: input.id,
      targetType: "data_request",
    });
    if (!isDataRequestDecision(input.decision)) {
      return yield* Effect.fail(validationError("Choose approve or reject."));
    }
    const reason = input.reason.trim();
    if (reason.length < dataRequestReasonMinLength) {
      return yield* Effect.fail(
        validationError("Add at least 10 characters of reason.")
      );
    }
    if (reason.length > dataRequestReasonMaxLength) {
      return yield* Effect.fail(
        validationError("Keep the reason to 500 characters.")
      );
    }
    const actionTaken = input.actionTaken.trim();
    if (actionTaken.length < actionTakenMinLength) {
      return yield* Effect.fail(validationError("State the action taken."));
    }
    if (actionTaken.length > actionTakenMaxLength) {
      return yield* Effect.fail(
        validationError("Keep the action taken to 200 characters.")
      );
    }
    const repository = yield* ReportingRepository;
    return yield* repository.decideDataRequest({
      actionTaken,
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      decision: input.decision as DataRequestDecision,
      id: input.id,
      now: input.now,
      reason,
    });
  }
);

export { dataRequestSchoolDayLimit };
