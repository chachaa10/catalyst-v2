import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { Effect } from "effect";

import { academicsErrorFromIdentity } from "./academics-errors";

export const authorizeAcademics = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(academicsErrorFromIdentity));
