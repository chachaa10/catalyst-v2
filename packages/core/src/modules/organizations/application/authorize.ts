import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { Effect } from "effect";

import { organizationsErrorFromIdentity } from "./organizations-errors";

export const authorizeOrganizations = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(organizationsErrorFromIdentity));
