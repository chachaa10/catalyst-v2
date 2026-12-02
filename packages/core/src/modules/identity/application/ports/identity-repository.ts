import { Context } from "effect";
import type { Effect } from "effect";

import type { AppError } from "../../../../shared/errors";
import type { Role } from "../../../../shared/roles";
import type { PermissionGrantRow } from "../../domain/permissions";
import type {
  GrantKey,
  NewRoleAssignment,
  RoleAssignment,
} from "../../domain/role-assignment";
import type {
  NewInvitation,
  StaffAccount,
  StaffAccountDetail,
  StaffInvitation,
  StaffRole,
} from "../../domain/staff";

export interface SetAccountActiveInput {
  active: boolean;
  actorId: string;
  actorRole: string;
  reason: string | null;
  userId: string;
}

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
  /** The grant set for one role. Falls back to the matrix default. */
  readonly grantsForRole: (
    role: Role
  ) => Effect.Effect<PermissionGrantRow[], AppError>;
  /** The full matrix, one row for each role, resource, and action. */
  readonly listGrants: () => Effect.Effect<PermissionGrantRow[], AppError>;
  /** Replace the matrix rows inside one transaction. */
  readonly saveGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<PermissionGrantRow[], AppError>;
  /** Atomically publish only the supplied cells, preserving all other grants. */
  readonly publishGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<
    { rows: PermissionGrantRow[]; status: "changed" | "unchanged" | "lockout" },
    AppError
  >;
  /** The staff accounts and the pending invitations. */
  readonly listStaff: (
    role: StaffRole | null
  ) => Effect.Effect<StaffAccount[], AppError>;
  readonly getStaffAccount: (
    userId: string
  ) => Effect.Effect<StaffAccountDetail | null, AppError>;
  readonly countActiveAdmins: () => Effect.Effect<number, AppError>;
  readonly hasUserWithEmail: (
    email: string
  ) => Effect.Effect<boolean, AppError>;
  readonly hasPendingInvitation: (
    email: string
  ) => Effect.Effect<boolean, AppError>;
  readonly createInvitation: (
    input: NewInvitation
  ) => Effect.Effect<StaffInvitation, AppError>;
  readonly setAccountActive: (
    input: SetAccountActiveInput
  ) => Effect.Effect<void, AppError>;
}

export class IdentityRepository extends Context.Service<
  IdentityRepository,
  IdentityRepositoryShape
>()("catalyst-v2/identity/IdentityRepository") {}
