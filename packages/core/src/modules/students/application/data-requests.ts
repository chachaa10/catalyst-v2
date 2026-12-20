import type { DataRequestType } from "@core/modules/students/domain/students";
import { dataRequestTypes } from "@core/modules/students/domain/students";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";
import { studentNotFoundError, studentValidationError } from "./student-errors";
import { recordStudentAudits } from "./student-event-recording";
import { authorizeStudent, inStudentTransaction } from "./transaction";

export const requestDataSubject = Effect.fn("students.requestDataSubject")(
  function* requestDataSubject(input: {
    actor: Actor;
    details: string;
    type: DataRequestType;
  }) {
    yield* authorizeStudent({
      action: "create",
      actor: input.actor,
      resource: "data_request",
      targetType: "data_request",
    });
    const details = input.details.trim();

    if (details.length < 10) {
      return yield* studentValidationError(
        "enter_the_details_use_10_characters_or_more"
      );
    }

    if (details.length > 2000) {
      return yield* studentValidationError(
        "keep_the_details_to_2000_characters"
      );
    }

    if (!dataRequestTypes.includes(input.type)) {
      return yield* studentValidationError("choose_the_request_type");
    }

    const repository = yield* StudentsRepository;
    const profile = yield* repository.findProfileByUser(input.actor.userId);

    if (!profile) {
      return yield* studentNotFoundError("student_record_not_found");
    }

    return yield* inStudentTransaction(
      "could_not_save_the_request",
      Effect.gen(function* createDataRequestTransaction() {
        const outcome = yield* repository.createDataRequest({
          actorId: input.actor.userId,
          actorRole: input.actor.role,
          details,
          profileId: profile.id,
          type: input.type,
        });

        yield* recordStudentAudits(
          outcome.auditEvents,
          "could_not_save_the_request"
        );

        return outcome.request;
      })
    );
  }
);

export const listDataRequests = Effect.fn("students.listDataRequests")(
  function* listDataRequests(input: { actor: Actor }) {
    yield* authorizeStudent({
      action: "read",
      actor: input.actor,
      resource: "data_request",
      targetType: "data_request",
    });
    const repository = yield* StudentsRepository;
    const profile = yield* repository.findProfileByUser(input.actor.userId);

    if (!profile) {
      return yield* studentNotFoundError("student_record_not_found");
    }

    return yield* repository.listDataRequests(profile.id);
  }
);
