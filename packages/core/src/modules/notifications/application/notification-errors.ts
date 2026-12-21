import { isDatabaseIdentityFailure } from "@core/shared/errors";

import { NotificationConflictError } from "./errors/conflict";
import {
  NotificationDatabaseError,
  notificationDatabaseError,
} from "./errors/database";
import {
  NotificationForbiddenError,
  notificationForbiddenError,
} from "./errors/forbidden";
import { NotificationNotFoundError } from "./errors/not-found";
import { NotificationUnavailableError } from "./errors/unavailable";
import { NotificationValidationError } from "./errors/validation";

export {
  NotificationConflictError,
  notificationConflictError,
} from "./errors/conflict";

export type { NotificationConflictReason } from "./errors/conflict";

export {
  NotificationDatabaseError,
  notificationDatabaseError,
} from "./errors/database";

export type { NotificationDatabaseReason } from "./errors/database";

export {
  NotificationForbiddenError,
  notificationForbiddenError,
} from "./errors/forbidden";

export type { NotificationForbiddenReason } from "./errors/forbidden";

export {
  NotificationNotFoundError,
  notificationNotFoundError,
} from "./errors/not-found";

export type { NotificationNotFoundReason } from "./errors/not-found";

export {
  NotificationUnavailableError,
  notificationUnavailableError,
} from "./errors/unavailable";

export type { NotificationUnavailableReason } from "./errors/unavailable";

export {
  NotificationValidationError,
  notificationValidationError,
} from "./errors/validation";

export type { NotificationValidationReason } from "./errors/validation";

export type NotificationError =
  | NotificationValidationError
  | NotificationNotFoundError
  | NotificationForbiddenError
  | NotificationConflictError
  | NotificationDatabaseError
  | NotificationUnavailableError;

export const isNotificationError = (
  value: unknown
): value is NotificationError =>
  value instanceof NotificationValidationError ||
  value instanceof NotificationNotFoundError ||
  value instanceof NotificationForbiddenError ||
  value instanceof NotificationConflictError ||
  value instanceof NotificationDatabaseError ||
  value instanceof NotificationUnavailableError;

export const notificationErrorFromIdentity = (cause: unknown) =>
  isDatabaseIdentityFailure(cause)
    ? notificationDatabaseError("authorize", cause)
    : notificationForbiddenError("action_not_allowed");
