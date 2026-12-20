import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { Effect } from "effect";

import { placementErrorFromIdentity } from "./placement-errors";

export const authorizePlacement = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(placementErrorFromIdentity));
