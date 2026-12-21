import { validateRoleScope } from "@core/modules/identity/domain/role-policy";
import type { Actor } from "@core/shared/actor";
import type { Role, ScopeType } from "@core/shared/roles";
import { Effect } from "effect";

import {
  identityConflictError,
  identityForbiddenError,
  identityNotFoundError,
  identityValidationError,
} from "./identity-errors";
import { recordIdentityAudits } from "./identity-event-recording";
import { IdentityRepository } from "./ports/identity-repository";
import { inIdentityTransaction } from "./transaction";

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
    return yield* identityForbiddenError("only_an_admin_can_assign_roles");
  }

  const scopeError = validateRoleScope(
    input.role,
    input.scopeType,
    input.scopeId
  );

  if (scopeError !== null) {
    if (scopeError.type === "role_scope_invalid") {
      return yield* identityValidationError("role_scope_invalid", {
        role: scopeError.role,
        scopeType: scopeError.scopeType,
      });
    }

    return yield* identityValidationError(
      scopeError.type === "global_scope_takes_no_id"
        ? "global_scope_does_not_take_a_scope_id"
        : "this_scope_needs_a_scope_id"
    );
  }

  const exists = yield* repository.userExists(input.userId);

  if (!exists) {
    return yield* identityNotFoundError("user_not_found");
  }

  const existing = yield* repository.findActiveGrant({
    role: input.role,
    scopeId: input.scopeId,
    scopeType: input.scopeType,
    userId: input.userId,
  });

  if (existing) {
    return yield* identityConflictError("this_role_is_already_active");
  }

  return yield* inIdentityTransaction(
    "could_not_assign_the_role",
    Effect.gen(function* assignRoleTransaction() {
      const outcome = yield* repository.createAssignment({
        grantedBy: input.actor.userId,
        role: input.role,
        scopeId: input.scopeId,
        scopeType: input.scopeType,
        userId: input.userId,
      });

      yield* recordIdentityAudits(
        outcome.auditEvents,
        "could_not_assign_the_role"
      );

      return outcome.assignment;
    })
  );
});
