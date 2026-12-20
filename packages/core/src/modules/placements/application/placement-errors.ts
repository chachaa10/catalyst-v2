import { Predicate } from "effect";

import { PlacementConflictError } from "./errors/conflict";
import {
  PlacementDatabaseError,
  placementDatabaseError,
} from "./errors/database";
import {
  PlacementForbiddenError,
  placementForbiddenError,
} from "./errors/forbidden";
import { PlacementNotFoundError } from "./errors/not-found";
import { PlacementValidationError } from "./errors/validation";

export {
  PlacementConflictError,
  placementConflictError,
} from "./errors/conflict";

export type { PlacementConflictReason } from "./errors/conflict";

export {
  PlacementDatabaseError,
  placementDatabaseError,
} from "./errors/database";

export type { PlacementDatabaseReason } from "./errors/database";

export {
  PlacementForbiddenError,
  placementForbiddenError,
} from "./errors/forbidden";

export type { PlacementForbiddenReason } from "./errors/forbidden";

export {
  PlacementNotFoundError,
  placementNotFoundError,
} from "./errors/not-found";

export type { PlacementNotFoundReason } from "./errors/not-found";

export {
  PlacementValidationError,
  placementValidationError,
} from "./errors/validation";

export type {
  PlacementValidationIssue,
  PlacementValidationReason,
} from "./errors/validation";

export type PlacementError =
  | PlacementValidationError
  | PlacementNotFoundError
  | PlacementForbiddenError
  | PlacementConflictError
  | PlacementDatabaseError;

export const isPlacementError = (value: unknown): value is PlacementError =>
  value instanceof PlacementValidationError ||
  value instanceof PlacementNotFoundError ||
  value instanceof PlacementForbiddenError ||
  value instanceof PlacementConflictError ||
  value instanceof PlacementDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const placementErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? placementDatabaseError("authorize", cause)
    : placementForbiddenError("action_not_allowed");
