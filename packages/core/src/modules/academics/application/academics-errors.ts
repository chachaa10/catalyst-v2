import { Predicate } from "effect";

import { AcademicsConflictError } from "./errors/conflict";
import {
  AcademicsDatabaseError,
  academicsDatabaseError,
} from "./errors/database";
import {
  AcademicsForbiddenError,
  academicsForbiddenError,
} from "./errors/forbidden";
import { AcademicsNotFoundError } from "./errors/not-found";
import { AcademicsValidationError } from "./errors/validation";

export {
  AcademicsConflictError,
  academicsConflictError,
} from "./errors/conflict";

export type { AcademicsConflictReason } from "./errors/conflict";

export {
  AcademicsDatabaseError,
  academicsDatabaseError,
} from "./errors/database";

export type { AcademicsDatabaseReason } from "./errors/database";

export {
  AcademicsForbiddenError,
  academicsForbiddenError,
} from "./errors/forbidden";

export type { AcademicsForbiddenReason } from "./errors/forbidden";

export {
  AcademicsNotFoundError,
  academicsNotFoundError,
} from "./errors/not-found";

export type { AcademicsNotFoundReason } from "./errors/not-found";

export {
  AcademicsValidationError,
  academicsValidationError,
} from "./errors/validation";

export type { AcademicsValidationReason } from "./errors/validation";

export type AcademicsError =
  | AcademicsValidationError
  | AcademicsNotFoundError
  | AcademicsForbiddenError
  | AcademicsConflictError
  | AcademicsDatabaseError;

export const isAcademicsError = (value: unknown): value is AcademicsError =>
  value instanceof AcademicsValidationError ||
  value instanceof AcademicsNotFoundError ||
  value instanceof AcademicsForbiddenError ||
  value instanceof AcademicsConflictError ||
  value instanceof AcademicsDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const academicsErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? academicsDatabaseError("authorize", cause)
    : academicsForbiddenError("action_not_allowed");
