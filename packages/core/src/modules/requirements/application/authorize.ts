import { authorize } from "@core/modules/identity/identity.public";
import type { AuthorizeInput } from "@core/modules/identity/identity.public";
import { Effect } from "effect";

import { requirementsErrorFromIdentity } from "./requirements-errors";

export const authorizeRequirements = (input: AuthorizeInput) =>
  authorize(input).pipe(Effect.mapError(requirementsErrorFromIdentity));
