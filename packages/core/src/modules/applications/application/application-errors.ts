import { Predicate } from "effect";

import { ApplicationConflictError } from "./errors/conflict";
import {
  ApplicationDatabaseError,
  applicationDatabaseError,
} from "./errors/database";
import {
  ApplicationForbiddenError,
  applicationForbiddenError,
} from "./errors/forbidden";
import { ApplicationNotFoundError } from "./errors/not-found";
import { ApplicationValidationError } from "./errors/validation";

export {
  ApplicationConflictError,
  applicationConflictError,
} from "./errors/conflict";

export type { ApplicationConflictReason } from "./errors/conflict";

export {
  ApplicationDatabaseError,
  applicationDatabaseError,
} from "./errors/database";

export type { ApplicationDatabaseReason } from "./errors/database";

export {
  ApplicationForbiddenError,
  applicationForbiddenError,
} from "./errors/forbidden";

export type { ApplicationForbiddenReason } from "./errors/forbidden";

export {
  ApplicationNotFoundError,
  applicationNotFoundError,
} from "./errors/not-found";

export type { ApplicationNotFoundReason } from "./errors/not-found";

export {
  ApplicationValidationError,
  applicationValidationError,
} from "./errors/validation";

export type { ApplicationValidationReason } from "./errors/validation";

export type ApplicationError =
  | ApplicationValidationError
  | ApplicationNotFoundError
  | ApplicationForbiddenError
  | ApplicationConflictError
  | ApplicationDatabaseError;

export const isApplicationError = (value: unknown): value is ApplicationError =>
  value instanceof ApplicationValidationError ||
  value instanceof ApplicationNotFoundError ||
  value instanceof ApplicationForbiddenError ||
  value instanceof ApplicationConflictError ||
  value instanceof ApplicationDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const applicationErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? applicationDatabaseError("authorize", cause)
    : applicationForbiddenError("action_not_allowed");
