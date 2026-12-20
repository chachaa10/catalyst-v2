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
import type { TransactionService } from "@core/shared/transaction";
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
  ) => Effect.Effect<RoleAssignment | null, IdentityError, TransactionService>;
  readonly findActiveGrant: (
    key: GrantKey
  ) => Effect.Effect<RoleAssignment | null, IdentityError, TransactionService>;
  readonly userExists: (
    userId: string
  ) => Effect.Effect<boolean, IdentityError, TransactionService>;
  readonly createAssignment: (
    input: NewRoleAssignment
  ) => Effect.Effect<RoleAssignment, IdentityError, TransactionService>;

  readonly grantsForRole: (
    role: Role
  ) => Effect.Effect<PermissionGrantRow[], IdentityError, TransactionService>;

  readonly listGrants: Effect.Effect<
    PermissionGrantRow[],
    IdentityError,
    TransactionService
  >;

  readonly saveGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<PermissionGrantRow[], IdentityError, TransactionService>;

  readonly publishGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<
    { rows: PermissionGrantRow[]; status: "changed" | "unchanged" | "lockout" },
    IdentityError,
    TransactionService
  >;

  readonly listStaff: (
    role: StaffRole | null
  ) => Effect.Effect<StaffAccount[], IdentityError, TransactionService>;
  readonly getStaffAccount: (
    userId: string
  ) => Effect.Effect<
    StaffAccountDetail | null,
    IdentityError,
    TransactionService
  >;
  readonly countActiveAdmins: Effect.Effect<
    number,
    IdentityError,
    TransactionService
  >;
  readonly hasUserWithEmail: (
    email: string
  ) => Effect.Effect<boolean, IdentityError, TransactionService>;
  readonly hasPendingInvitation: (
    email: string
  ) => Effect.Effect<boolean, IdentityError, TransactionService>;
  readonly createInvitation: (
    input: NewInvitation
  ) => Effect.Effect<StaffInvitation, IdentityError, TransactionService>;
  readonly setAccountActive: (
    input: SetAccountActiveInput
  ) => Effect.Effect<void, IdentityError, TransactionService>;
  readonly getAccountSecurity: (input: {
    currentSessionToken: string;
    now: Date;
    userId: string;
  }) => Effect.Effect<
    AccountSecurityView | null,
    IdentityError,
    TransactionService
  >;
  readonly revokeAccountSession: (input: {
    actorId: string;
    actorRole: string;
    currentSessionToken: string;
    now: Date;
    sessionId: string;
  }) => Effect.Effect<RevokedSessionSummary, IdentityError, TransactionService>;
  readonly revokeOtherAccountSessions: (input: {
    actorId: string;
    actorRole: string;
    currentSessionToken: string;
  }) => Effect.Effect<RevokeOthersSummary, IdentityError, TransactionService>;
}

export class IdentityRepository extends Context.Service<
  IdentityRepository,
  IdentityRepositoryContract
>()("catalyst-v2/identity/IdentityRepository") {}
