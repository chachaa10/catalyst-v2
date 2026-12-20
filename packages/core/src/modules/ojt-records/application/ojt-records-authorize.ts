import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { Effect } from "effect";

import { ojtRecordsErrorFromIdentity } from "./ojt-records-errors";

export const authorizeOjtRecords = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(ojtRecordsErrorFromIdentity));
