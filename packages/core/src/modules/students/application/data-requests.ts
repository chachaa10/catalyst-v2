import { authorize } from "@core/modules/identity/identity.public";
import type { DataRequestType } from "@core/modules/students/domain/students";
import { dataRequestTypes } from "@core/modules/students/domain/students";
import type { Actor } from "@core/shared/actor";
import {
  notFoundError as notFoundAppError,
  validationError as validationAppError,
} from "@core/shared/errors";
import { Effect } from "effect";

import { StudentsRepository } from "./ports/students-repository";

const notFoundError = (message: string) =>
  Effect.fail(notFoundAppError(message));

const validationError = (message: string) =>
  Effect.fail(validationAppError(message));

const detailsError = "Enter the details. Use 10 characters or more.";

export const requestDataSubject = Effect.fn("students.requestDataSubject")(
  function* requestDataSubject(input: {
    actor: Actor;
    details: string;
    type: DataRequestType;
  }) {
    yield* authorize({
      action: "create",
      actor: input.actor,
      resource: "data_request",
      targetType: "data_request",
    });
    const details = input.details.trim();

    if (details.length < 10) {
      return yield* validationError(detailsError);
    }

    if (details.length > 2000) {
      return yield* validationError("Keep the details to 2000 characters.");
    }

    if (!dataRequestTypes.includes(input.type)) {
      return yield* validationError("Choose the request type.");
    }

    const repository = yield* StudentsRepository;
    const profile = yield* repository.findProfileByUser(input.actor.userId);

    if (!profile) {
      return yield* notFoundError("Student record not found.");
    }

    return yield* repository.createDataRequest({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      details,
      profileId: profile.id,
      type: input.type,
    });
  }
);

export const listDataRequests = Effect.fn("students.listDataRequests")(
  function* listDataRequests(input: { actor: Actor }) {
    yield* authorize({
      action: "read",
      actor: input.actor,
      resource: "data_request",
      targetType: "data_request",
    });
    const repository = yield* StudentsRepository;
    const profile = yield* repository.findProfileByUser(input.actor.userId);

    if (!profile) {
      return yield* notFoundError("Student record not found.");
    }

    return yield* repository.listDataRequests(profile.id);
  }
);
