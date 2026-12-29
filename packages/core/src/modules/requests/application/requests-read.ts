import {
  requestKindFilterOf,
  requestStatusFilterOf,
} from "@core/modules/requests/domain/requests";
import type {
  ConcernDetail,
  NewRequestOptions,
  RequestDetailResolution,
  RequestListRead,
} from "@core/modules/requests/domain/requests";
import type { Actor } from "@core/shared/actor";
import { Effect } from "effect";

import { RequestsRepository } from "./ports/requests-repository";
import { requestForbiddenError, requestNotFoundError } from "./request-errors";

const ensureStudent = (actor: Actor) =>
  actor.role === "student"
    ? Effect.void
    : Effect.fail(
        requestForbiddenError("this_area_belongs_to_the_student_account")
      );

export const listOwnRequests = Effect.fn("requests.listOwnRequests")(
  function* listOwnRequests(input: {
    actor: Actor;
    kind: string | null;
    status: string | null;
  }) {
    yield* ensureStudent(input.actor);
    const repository = yield* RequestsRepository;

    const rows = yield* repository.listOwnRequests({
      actorId: input.actor.userId,
    });

    const kindFilter = requestKindFilterOf(input.kind);
    const statusFilter = requestStatusFilterOf(input.status);

    const byKind =
      kindFilter === "all"
        ? rows
        : rows.filter((row) => row.kind === kindFilter);

    const counts = {
      all: byKind.length,
      closed: byKind.filter((row) => row.statusGroup === "closed").length,
      open: byKind.filter((row) => row.statusGroup === "open").length,
    };

    const items =
      statusFilter === "all"
        ? byKind
        : byKind.filter((row) => row.statusGroup === statusFilter);

    return {
      counts,
      items,
      kindFilter,
      statusFilter,
      total: rows.length,
    } satisfies RequestListRead;
  }
);

export const readRequestDetail = Effect.fn("requests.readRequestDetail")(
  function* readRequestDetail(input: { actor: Actor; slug: string }) {
    yield* ensureStudent(input.actor);
    const slug = input.slug.trim();

    if (slug.length === 0) {
      return yield* requestNotFoundError("the_request_is_not_available");
    }

    const repository = yield* RequestsRepository;

    const resolution = yield* repository.readDetail({
      actorId: input.actor.userId,
      slug,
    });

    if (resolution === null) {
      return yield* requestNotFoundError("the_request_is_not_available");
    }

    return resolution satisfies RequestDetailResolution;
  }
);

export const readConcernDetail = Effect.fn("requests.readConcernDetail")(
  function* readConcernDetail(input: { actor: Actor; slug: string }) {
    yield* ensureStudent(input.actor);
    const slug = input.slug.trim();

    if (slug.length === 0) {
      return yield* requestNotFoundError("the_concern_is_not_available");
    }

    const repository = yield* RequestsRepository;

    const detail = yield* repository.readConcernDetail({
      actorId: input.actor.userId,
      slug,
    });

    if (detail === null) {
      return yield* requestNotFoundError("the_concern_is_not_available");
    }

    return detail satisfies ConcernDetail;
  }
);

export const readNewRequestOptions = Effect.fn(
  "requests.readNewRequestOptions"
)(function* readNewRequestOptions(input: { actor: Actor }) {
  yield* ensureStudent(input.actor);
  const repository = yield* RequestsRepository;

  const options = yield* repository.readNewRequestOptions({
    actorId: input.actor.userId,
  });

  return {
    ...options,
    placement: input.actor.graduated === true ? null : options.placement,
  } satisfies NewRequestOptions;
});

export const listAssignedCorrections = Effect.fn(
  "requests.listAssignedCorrections"
)(function* listAssignedCorrections(input: { actor: Actor }) {
  if (input.actor.role !== "admin" && input.actor.role !== "auditor") {
    return yield* requestForbiddenError("action_not_allowed");
  }

  const repository = yield* RequestsRepository;

  return yield* repository.listAssignedCorrections({
    actorId: input.actor.userId,
    role: input.actor.role,
  });
});
