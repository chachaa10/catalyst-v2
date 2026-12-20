import { RequestValidationError } from "@core/modules/requests/domain/requests";
import { Predicate } from "effect";

import { RequestConflictError } from "./errors/conflict";
import { RequestDatabaseError, requestDatabaseError } from "./errors/database";
import {
  RequestForbiddenError,
  requestForbiddenError,
} from "./errors/forbidden";
import { RequestNotFoundError } from "./errors/not-found";
import { RequestInputValidationError } from "./errors/validation";

export { RequestConflictError, requestConflictError } from "./errors/conflict";

export type { RequestConflictReason } from "./errors/conflict";

export { RequestDatabaseError, requestDatabaseError } from "./errors/database";

export type { RequestDatabaseReason } from "./errors/database";

export {
  RequestForbiddenError,
  requestForbiddenError,
} from "./errors/forbidden";

export type { RequestForbiddenReason } from "./errors/forbidden";

export { RequestNotFoundError, requestNotFoundError } from "./errors/not-found";

export type { RequestNotFoundReason } from "./errors/not-found";

export {
  RequestInputValidationError,
  requestValidationError,
} from "./errors/validation";

export type { RequestValidationReason } from "./errors/validation";

export type RequestError =
  | RequestInputValidationError
  | RequestValidationError
  | RequestForbiddenError
  | RequestNotFoundError
  | RequestConflictError
  | RequestDatabaseError;

export const isRequestError = (value: unknown): value is RequestError =>
  value instanceof RequestInputValidationError ||
  value instanceof RequestValidationError ||
  value instanceof RequestForbiddenError ||
  value instanceof RequestNotFoundError ||
  value instanceof RequestConflictError ||
  value instanceof RequestDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const requestErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? requestDatabaseError("authorize", cause)
    : requestForbiddenError("action_not_allowed");
