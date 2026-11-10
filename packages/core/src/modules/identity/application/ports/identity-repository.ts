import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type {
  GrantKey,
  NewRoleAssignment,
  RoleAssignment,
} from "../../domain/role-assignment";

export interface IdentityRepositoryShape {
  readonly findActiveByUser: (
    userId: string
  ) => Effect.Effect<RoleAssignment | null, AppError>;
  readonly findActiveGrant: (
    key: GrantKey
  ) => Effect.Effect<RoleAssignment | null, AppError>;
  readonly userExists: (userId: string) => Effect.Effect<boolean, AppError>;
  readonly createAssignment: (
    input: NewRoleAssignment
  ) => Effect.Effect<RoleAssignment, AppError>;
}

export class IdentityRepository extends Context.Service<
  IdentityRepository,
  IdentityRepositoryShape
>()("catalyst-v2/identity/IdentityRepository") {}
