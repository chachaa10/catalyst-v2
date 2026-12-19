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
import type { AppError } from "@core/shared/errors";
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
  ) => Effect.Effect<RoleAssignment | null, AppError>;
  readonly findActiveGrant: (
    key: GrantKey
  ) => Effect.Effect<RoleAssignment | null, AppError>;
  readonly userExists: (userId: string) => Effect.Effect<boolean, AppError>;
  readonly createAssignment: (
    input: NewRoleAssignment
  ) => Effect.Effect<RoleAssignment, AppError>;

  readonly grantsForRole: (
    role: Role
  ) => Effect.Effect<PermissionGrantRow[], AppError>;

  readonly listGrants: Effect.Effect<PermissionGrantRow[], AppError>;

  readonly saveGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<PermissionGrantRow[], AppError>;

  readonly publishGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<
    { rows: PermissionGrantRow[]; status: "changed" | "unchanged" | "lockout" },
    AppError
  >;

  readonly listStaff: (
    role: StaffRole | null
  ) => Effect.Effect<StaffAccount[], AppError>;
  readonly getStaffAccount: (
    userId: string
  ) => Effect.Effect<StaffAccountDetail | null, AppError>;
  readonly countActiveAdmins: Effect.Effect<number, AppError>;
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
  readonly getAccountSecurity: (input: {
    currentSessionToken: string;
    now: Date;
    userId: string;
  }) => Effect.Effect<AccountSecurityView | null, AppError>;
  readonly revokeAccountSession: (input: {
    actorId: string;
    actorRole: string;
    currentSessionToken: string;
    now: Date;
    sessionId: string;
  }) => Effect.Effect<RevokedSessionSummary, AppError>;
  readonly revokeOtherAccountSessions: (input: {
    actorId: string;
    actorRole: string;
    currentSessionToken: string;
  }) => Effect.Effect<RevokeOthersSummary, AppError>;
}

export class IdentityRepository extends Context.Service<
  IdentityRepository,
  IdentityRepositoryContract
>()("catalyst-v2/identity/IdentityRepository") {}
