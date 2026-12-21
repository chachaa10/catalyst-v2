import type { OjtRecordsDatabaseReason } from "@core/modules/ojt-records/application/ojt-records-errors";
import {
  isOjtRecordsError,
  ojtRecordsDatabaseError,
} from "@core/modules/ojt-records/application/ojt-records-errors";

export const asOjtRecordsError = (
  cause: unknown,
  reason: OjtRecordsDatabaseReason
) => {
  if (isOjtRecordsError(cause)) {
    return cause;
  }

  if (cause instanceof Error && isOjtRecordsError(cause.cause)) {
    return cause.cause;
  }

  return ojtRecordsDatabaseError(reason, cause);
};
