import { Effect } from "effect";

import type { Actor } from "../../../shared/actor";
import {
  conflictError,
  forbiddenError,
  notFoundError,
} from "../../../shared/errors";
import type { Role, ScopeType } from "../../../shared/roles";
import { validateRoleScope } from "../domain/role-policy";
import { IdentityRepository } from "./ports/identity-repository";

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
    return yield* forbiddenError("Only an admin can assign roles.");
  }

  const scopeError = validateRoleScope(
    input.role,
    input.scopeType,
    input.scopeId
  );
  if (scopeError) {
    return yield* scopeError;
  }

  const exists = yield* repository.userExists(input.userId);
  if (!exists) {
    return yield* notFoundError("User not found.");
  }

  const existing = yield* repository.findActiveGrant({
    role: input.role,
    scopeId: input.scopeId,
    scopeType: input.scopeType,
    userId: input.userId,
  });
  if (existing) {
    return yield* conflictError("This role is already active.");
  }

  return yield* repository.createAssignment({
    grantedBy: input.actor.userId,
    role: input.role,
    scopeId: input.scopeId,
    scopeType: input.scopeType,
    userId: input.userId,
  });
});
