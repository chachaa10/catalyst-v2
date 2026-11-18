import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import { notFoundError, validationError } from "../../../shared/errors";
import { authorize } from "../../identity/identity.public";
import type { DataRequestType } from "../domain/students";
import { dataRequestTypes } from "../domain/students";
import { StudentsRepository } from "./ports/students-repository";

const detailsError = "Enter the details. Use 10 characters or more.";

/** The student submits one request for access, correction, or deletion. */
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
