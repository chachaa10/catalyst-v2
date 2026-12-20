import { Predicate } from "effect";

import { InternshipConflictError } from "./errors/conflict";
import {
  InternshipDatabaseError,
  internshipDatabaseError,
} from "./errors/database";
import {
  InternshipForbiddenError,
  internshipForbiddenError,
} from "./errors/forbidden";
import { InternshipNotFoundError } from "./errors/not-found";
import { InternshipValidationError } from "./errors/validation";

export {
  InternshipValidationError,
  internshipValidationError,
} from "./errors/validation";

export type { InternshipValidationReason } from "./errors/validation";

export {
  InternshipForbiddenError,
  internshipForbiddenError,
} from "./errors/forbidden";

export type { InternshipForbiddenReason } from "./errors/forbidden";

export {
  InternshipNotFoundError,
  internshipNotFoundError,
} from "./errors/not-found";

export type { InternshipNotFoundReason } from "./errors/not-found";

export {
  InternshipConflictError,
  internshipConflictError,
} from "./errors/conflict";

export type { InternshipConflictReason } from "./errors/conflict";

export {
  InternshipDatabaseError,
  internshipDatabaseError,
} from "./errors/database";

export type { InternshipDatabaseReason } from "./errors/database";

export type InternshipError =
  | InternshipValidationError
  | InternshipForbiddenError
  | InternshipNotFoundError
  | InternshipConflictError
  | InternshipDatabaseError;

export const isInternshipError = (value: unknown): value is InternshipError =>
  value instanceof InternshipValidationError ||
  value instanceof InternshipForbiddenError ||
  value instanceof InternshipNotFoundError ||
  value instanceof InternshipConflictError ||
  value instanceof InternshipDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const internshipErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? internshipDatabaseError("authorize", cause)
    : internshipForbiddenError("action_not_allowed");
