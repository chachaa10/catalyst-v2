import { Predicate } from "effect";

import { IdentityConflictError } from "./errors/conflict";
import {
  IdentityDatabaseError,
  identityDatabaseError,
} from "./errors/database";
import {
  IdentityForbiddenError,
  identityForbiddenError,
} from "./errors/forbidden";
import { IdentityNotFoundError } from "./errors/not-found";
import { IdentityValidationError } from "./errors/validation";

export {
  IdentityValidationError,
  identityValidationError,
} from "./errors/validation";

export type { IdentityValidationReason } from "./errors/validation";

export {
  IdentityForbiddenError,
  identityForbiddenError,
} from "./errors/forbidden";

export type { IdentityForbiddenReason } from "./errors/forbidden";

export {
  IdentityNotFoundError,
  identityNotFoundError,
} from "./errors/not-found";

export type { IdentityNotFoundReason } from "./errors/not-found";

export {
  IdentityConflictError,
  identityConflictError,
} from "./errors/conflict";

export type { IdentityConflictReason } from "./errors/conflict";

export {
  IdentityDatabaseError,
  identityDatabaseError,
} from "./errors/database";

export type { IdentityDatabaseReason } from "./errors/database";

export type IdentityError =
  | IdentityValidationError
  | IdentityForbiddenError
  | IdentityNotFoundError
  | IdentityConflictError
  | IdentityDatabaseError;

export const isIdentityError = (value: unknown): value is IdentityError =>
  value instanceof IdentityValidationError ||
  value instanceof IdentityForbiddenError ||
  value instanceof IdentityNotFoundError ||
  value instanceof IdentityConflictError ||
  value instanceof IdentityDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const identityErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? identityDatabaseError("authorize", cause)
    : identityForbiddenError("action_not_allowed");
