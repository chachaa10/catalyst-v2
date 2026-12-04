import { validateRoleScope } from "@core/modules/identity/domain/role-policy";
import type { Actor } from "@core/shared/actor";
import type { AppError } from "@core/shared/errors";
import {
  conflictError,
  forbiddenError,
  notFoundError,
} from "@core/shared/errors";
import type { Role, ScopeType } from "@core/shared/roles";
import { Effect } from "effect";

import { IdentityRepository } from "./ports/identity-repository";

const fail = (error: AppError) => Effect.fail(error);

export interface AssignRoleInput {
  actor: Actor;
  userId: string;
  role: Role;
  scopeType: ScopeType;
  scopeId: string | null;
}

export const assignRole = Effect.fn("identity.assignRole")(function* assignRole(
  input: AssignRoleInput
) {
  const repository = yield* IdentityRepository;

  if (input.actor.role !== "admin") {
    return yield* fail(forbiddenError("Only an admin can assign roles."));
  }

  const scopeError = validateRoleScope(
    input.role,
    input.scopeType,
    input.scopeId
  );

  if (scopeError) {
    return yield* fail(scopeError);
  }

  const exists = yield* repository.userExists(input.userId);

  if (!exists) {
    return yield* fail(notFoundError("User not found."));
  }

  const existing = yield* repository.findActiveGrant({
    role: input.role,
    scopeId: input.scopeId,
    scopeType: input.scopeType,
    userId: input.userId,
  });

  if (existing) {
    return yield* fail(conflictError("This role is already active."));
  }

  return yield* repository.createAssignment({
    grantedBy: input.actor.userId,
    role: input.role,
    scopeId: input.scopeId,
    scopeType: input.scopeType,
    userId: input.userId,
  });
});
