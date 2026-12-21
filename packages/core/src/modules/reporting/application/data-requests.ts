import type { DataRequestStatus } from "@core/modules/reporting/domain/data-request";
import {
  dataRequestReasonMaxLength,
  dataRequestReasonMinLength,
  isDataRequestDecision,
  isDataRequestStatus,
  isDataRequestType,
} from "@core/modules/reporting/domain/data-request";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { ReportingRepository } from "./ports/reporting-repository";
import { reportingValidationError } from "./reporting-errors";
import {
  queueReportingAdminNotices,
  recordReportingAudits,
} from "./reporting-events";
import { authorizeReporting, inReportingTransaction } from "./transaction";

const detailsMinLength = 10;
const detailsMaxLength = 2000;
const actionTakenMinLength = 3;
const actionTakenMaxLength = 200;

export const submitDataRequest = Effect.fn("reporting.submitDataRequest")(
  function* submitDataRequest(input: {
    actor: Actor;
    details: string;
    now: Date;
    type: string;
  }) {
    yield* authorizeReporting({
      action: "create",
      actor: input.actor,
      resource: "data_request",
      targetType: "data_request",
    });

    if (!isDataRequestType(input.type)) {
      return yield* reportingValidationError("choose_a_request_type");
    }

    const { type } = input;
    const details = input.details.trim();

    if (details.length < detailsMinLength) {
      return yield* reportingValidationError(
        "add_at_least_10_characters_of_detail"
      );
    }

    if (details.length > detailsMaxLength) {
      return yield* reportingValidationError(
        "keep_the_detail_to_2000_characters"
      );
    }

    const repository = yield* ReportingRepository;

    return yield* inReportingTransaction(
      "could_not_submit_the_data_request",
      Effect.gen(function* submitDataRequestTransaction() {
        const outcome = yield* repository.submitDataRequest({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          details,
          now: input.now,
          type,
        });

        yield* recordReportingAudits(
          outcome.auditEvents,
          "could_not_submit_the_data_request"
        );
        yield* queueReportingAdminNotices(
          outcome.noticeEvents,
          "could_not_submit_the_data_request"
        );

        return outcome.dataRequest;
      })
    );
  }
);

export const listDataRequests = Effect.fn("reporting.listDataRequests")(
  function* listDataRequests(input: {
    actor: Actor;
    now: Date;
    status?: string | null;
  }) {
    yield* authorizeReporting({
      action: "read",
      actor: input.actor,
      resource: "data_request",
      targetType: "data_request",
    });

    const status: DataRequestStatus | null =
      input.status !== null &&
      input.status !== undefined &&
      isDataRequestStatus(input.status)
        ? input.status
        : null;

    const repository = yield* ReportingRepository;

    return yield* repository.listDataRequests({ now: input.now, status });
  }
);

export const listOwnDataRequests = Effect.fn("reporting.listOwnDataRequests")(
  function* listOwnDataRequests(input: { actor: Actor; now: Date }) {
    yield* authorizeReporting({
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

export const decideDataRequest = Effect.fn("reporting.decideDataRequest")(
  function* decideDataRequest(input: {
    actionTaken: string;
    actor: Actor;
    decision: string;
    id: string;
    now: Date;
    reason: string;
  }) {
    yield* authorizeReporting({
      action: "decide",
      actor: input.actor,
      resource: "data_request",
      targetId: input.id,
      targetType: "data_request",
    });

    if (!isDataRequestDecision(input.decision)) {
      return yield* reportingValidationError("choose_approve_or_reject");
    }

    const { decision } = input;
    const reason = input.reason.trim();

    if (reason.length < dataRequestReasonMinLength) {
      return yield* reportingValidationError(
        "add_at_least_10_characters_of_reason"
      );
    }

    if (reason.length > dataRequestReasonMaxLength) {
      return yield* reportingValidationError(
        "keep_the_reason_to_500_characters"
      );
    }

    const actionTaken = input.actionTaken.trim();

    if (actionTaken.length < actionTakenMinLength) {
      return yield* reportingValidationError("state_the_action_taken");
    }

    if (actionTaken.length > actionTakenMaxLength) {
      return yield* reportingValidationError(
        "keep_the_action_taken_to_200_characters"
      );
    }

    const repository = yield* ReportingRepository;

    return yield* inReportingTransaction(
      "could_not_decide_the_data_request",
      Effect.gen(function* decideDataRequestTransaction() {
        const outcome = yield* repository.decideDataRequest({
          actionTaken,
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          decision,
          id: input.id,
          now: input.now,
          reason,
        });

        yield* recordReportingAudits(
          outcome.auditEvents,
          "could_not_decide_the_data_request"
        );

        return outcome.dataRequest;
      })
    );
  }
);

export { dataRequestSchoolDayLimit } from "@core/modules/reporting/domain/data-request";
