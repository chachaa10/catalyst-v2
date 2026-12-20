import type { IdentityError } from "@core/modules/identity/application/identity-errors";
import type { PermissionGrantRow } from "@core/modules/identity/domain/permissions";
import type {
  GrantKey,
  NewRoleAssignment,
  RoleAssignment,
} from "@core/modules/identity/domain/role-assignment";
import type {
  AccountSecurityView,
  RevokedSessionSummary,
  RevokeOthersSummary,
} from "@core/modules/identity/domain/security-account";
import type {
  NewInvitation,
  StaffAccount,
  StaffAccountDetail,
  StaffInvitation,
  StaffRole,
} from "@core/modules/identity/domain/staff";
import type { Role } from "@core/shared/roles";
import { Context } from "effect";
import type { Effect } from "effect";

interface SetAccountActiveInput {
  active: boolean;
  actorId: string;
  actorRole: string;
  reason: string | null;
  userId: string;
}

export interface IdentityRepositoryContract {
  readonly findActiveByUser: (
    userId: string
  ) => Effect.Effect<RoleAssignment | null, IdentityError>;
  readonly findActiveGrant: (
    key: GrantKey
  ) => Effect.Effect<RoleAssignment | null, IdentityError>;
  readonly userExists: (
    userId: string
  ) => Effect.Effect<boolean, IdentityError>;
  readonly createAssignment: (
    input: NewRoleAssignment
  ) => Effect.Effect<RoleAssignment, IdentityError>;

  readonly grantsForRole: (
    role: Role
  ) => Effect.Effect<PermissionGrantRow[], IdentityError>;

  readonly listGrants: Effect.Effect<PermissionGrantRow[], IdentityError>;

  readonly saveGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<PermissionGrantRow[], IdentityError>;

  readonly publishGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<
    { rows: PermissionGrantRow[]; status: "changed" | "unchanged" | "lockout" },
    IdentityError
  >;

  readonly listStaff: (
    role: StaffRole | null
  ) => Effect.Effect<StaffAccount[], IdentityError>;
  readonly getStaffAccount: (
    userId: string
  ) => Effect.Effect<StaffAccountDetail | null, IdentityError>;
  readonly countActiveAdmins: Effect.Effect<number, IdentityError>;
  readonly hasUserWithEmail: (
    email: string
  ) => Effect.Effect<boolean, IdentityError>;
  readonly hasPendingInvitation: (
    email: string
  ) => Effect.Effect<boolean, IdentityError>;
  readonly createInvitation: (
    input: NewInvitation
  ) => Effect.Effect<StaffInvitation, IdentityError>;
  readonly setAccountActive: (
    input: SetAccountActiveInput
  ) => Effect.Effect<void, IdentityError>;
  readonly getAccountSecurity: (input: {
    currentSessionToken: string;
    now: Date;
    userId: string;
  }) => Effect.Effect<AccountSecurityView | null, IdentityError>;
  readonly revokeAccountSession: (input: {
    actorId: string;
    actorRole: string;
    currentSessionToken: string;
    now: Date;
    sessionId: string;
  }) => Effect.Effect<RevokedSessionSummary, IdentityError>;
  readonly revokeOtherAccountSessions: (input: {
    actorId: string;
    actorRole: string;
    currentSessionToken: string;
  }) => Effect.Effect<RevokeOthersSummary, IdentityError>;
}

export class IdentityRepository extends Context.Service<
  IdentityRepository,
  IdentityRepositoryContract
>()("catalyst-v2/identity/IdentityRepository") {}
