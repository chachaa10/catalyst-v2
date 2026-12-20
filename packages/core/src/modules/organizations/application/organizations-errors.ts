import { Predicate } from "effect";

import { OrganizationsConflictError } from "./errors/conflict";
import {
  OrganizationsDatabaseError,
  organizationsDatabaseError,
} from "./errors/database";
import {
  OrganizationsForbiddenError,
  organizationsForbiddenError,
} from "./errors/forbidden";
import { OrganizationsNotFoundError } from "./errors/not-found";
import { OrganizationsValidationError } from "./errors/validation";

export {
  OrganizationsConflictError,
  organizationsConflictError,
} from "./errors/conflict";

export type { OrganizationsConflictReason } from "./errors/conflict";

export {
  OrganizationsDatabaseError,
  organizationsDatabaseError,
} from "./errors/database";

export type { OrganizationsDatabaseReason } from "./errors/database";

export {
  OrganizationsForbiddenError,
  organizationsForbiddenError,
} from "./errors/forbidden";

export type { OrganizationsForbiddenReason } from "./errors/forbidden";

export {
  OrganizationsNotFoundError,
  organizationsNotFoundError,
} from "./errors/not-found";

export type { OrganizationsNotFoundReason } from "./errors/not-found";

export {
  OrganizationsValidationError,
  organizationsValidationError,
} from "./errors/validation";

export type { OrganizationsValidationReason } from "./errors/validation";

export type OrganizationsError =
  | OrganizationsValidationError
  | OrganizationsNotFoundError
  | OrganizationsForbiddenError
  | OrganizationsConflictError
  | OrganizationsDatabaseError;

export const isOrganizationsError = (
  value: unknown
): value is OrganizationsError =>
  value instanceof OrganizationsValidationError ||
  value instanceof OrganizationsNotFoundError ||
  value instanceof OrganizationsForbiddenError ||
  value instanceof OrganizationsConflictError ||
  value instanceof OrganizationsDatabaseError;

const isDatabaseIdentityFailure = (cause: unknown) =>
  Predicate.isObject(cause) &&
  (("code" in cause && cause["code"] === "DATABASE") ||
    ("_tag" in cause && cause["_tag"] === "IdentityDatabaseError"));

export const organizationsErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? organizationsDatabaseError("authorize", cause)
    : organizationsForbiddenError("action_not_allowed");
