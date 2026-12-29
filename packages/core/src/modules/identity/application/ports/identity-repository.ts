import type { AuditInput } from "@core/modules/audit/audit.public";
import type { IdentityError } from "@core/modules/identity/application/identity-errors";
import type { DeploymentAdminRecord } from "@core/modules/identity/domain/deployment-admin";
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

export interface AuditEvents {
  readonly auditEvents: readonly AuditInput[];
}

export interface RoleAssignmentOutcome extends AuditEvents {
  readonly assignment: RoleAssignment;
}

export interface StaffInvitationOutcome extends AuditEvents {
  readonly invitation: StaffInvitation;
}

export interface SessionRevocationOutcome extends AuditEvents {
  readonly revocation: RevokedSessionSummary;
}

export interface SessionsRevocationOutcome extends AuditEvents {
  readonly revocation: RevokeOthersSummary;
}

interface SetAccountActiveInput {
  active: boolean;
  actorId: string;
  actorRole: string;
  reason: string | null;
  userId: string;
}

export interface AccountProfile {
  readonly email: string;
  readonly id: bigint;
  readonly name: string;
}

export interface RecoveryTarget {
  readonly email: string;
  readonly id: bigint;
}

export interface RecoveryChallenge {
  readonly createdAt: Date;
  readonly id: bigint;
  readonly value: string;
}

export interface RecoveryCredentialTarget {
  readonly id: bigint;
  readonly role: Role;
}

export interface InvitationActivationTarget {
  readonly id: bigint;
  readonly role: Role;
}

export interface IdentityRepositoryContract {
  readonly graduateAccess: (
    userId: string,
    now: Date
  ) => Effect.Effect<"limited" | "expired" | "regular", IdentityError>;
  readonly deactivateGraduates: (
    now: Date
  ) => Effect.Effect<number, IdentityError>;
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
  ) => Effect.Effect<RoleAssignmentOutcome, IdentityError>;

  readonly grantsForRole: (
    role: Role
  ) => Effect.Effect<PermissionGrantRow[], IdentityError>;

  readonly listGrants: Effect.Effect<PermissionGrantRow[], IdentityError>;

  readonly saveGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<
    { rows: PermissionGrantRow[] } & AuditEvents,
    IdentityError
  >;

  readonly publishGrants: (input: {
    actorId: string;
    actorRole: string;
    rows: PermissionGrantRow[];
  }) => Effect.Effect<
    {
      auditEvents: readonly AuditInput[];
      rows: PermissionGrantRow[];
      status: "changed" | "unchanged" | "lockout";
    },
    IdentityError
  >;

  readonly listStaff: (
    role: StaffRole | null
  ) => Effect.Effect<StaffAccount[], IdentityError>;
  readonly getStaffAccount: (
    userId: string
  ) => Effect.Effect<StaffAccountDetail | null, IdentityError>;
  readonly countActiveAdmins: Effect.Effect<number, IdentityError>;
  readonly countActiveAuditors: Effect.Effect<number, IdentityError>;
  readonly notifyAuditorDeactivation: (input: {
    auditorId: string;
    name: string;
    reason: string;
    released: number;
    waitingRevisions: number;
  }) => Effect.Effect<void, IdentityError>;
  readonly hasUserWithEmail: (
    email: string
  ) => Effect.Effect<boolean, IdentityError>;
  readonly hasPendingInvitation: (
    email: string
  ) => Effect.Effect<boolean, IdentityError>;
  readonly createInvitation: (
    input: NewInvitation
  ) => Effect.Effect<StaffInvitationOutcome, IdentityError>;
  readonly setAccountActive: (
    input: SetAccountActiveInput
  ) => Effect.Effect<AuditEvents, IdentityError>;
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
  }) => Effect.Effect<SessionRevocationOutcome, IdentityError>;
  readonly revokeOtherAccountSessions: (input: {
    actorId: string;
    actorRole: string;
    currentSessionToken: string;
  }) => Effect.Effect<SessionsRevocationOutcome, IdentityError>;
  readonly findAdminsForDeployment: Effect.Effect<
    DeploymentAdminRecord[],
    IdentityError
  >;
  readonly deactivateAdminForDeployment: (input: {
    adminId: bigint;
    reason: string;
  }) => Effect.Effect<void, IdentityError>;
  readonly createDeploymentAdmin: (input: {
    email: string;
    givenName: string;
    institutionId: bigint | null;
    name: string;
    passwordHash: string;
    slug: string;
    surname: string;
  }) => Effect.Effect<
    { email: string; id: bigint; slug: string },
    IdentityError
  >;
  readonly recordDeploymentAudit: (input: {
    action: string;
    entityId: bigint;
    newAdminSlug: string;
    previousAdminSlug: string | null;
    reason: string | null;
  }) => Effect.Effect<void, IdentityError>;
  readonly getAccountProfile: (
    userId: string
  ) => Effect.Effect<AccountProfile | null, IdentityError>;
  readonly updateDisplayName: (input: {
    actorId: string;
    actorRole: string;
    name: string;
    userId: string;
  }) => Effect.Effect<AuditEvents, IdentityError>;
  readonly findInvitationActivation: (input: {
    invitationTokenHash: string;
    now: Date;
  }) => Effect.Effect<InvitationActivationTarget | null, IdentityError>;
  readonly consumeInvitationActivation: (input: {
    id: bigint;
    invitationTokenHash: string;
    now: Date;
    passwordHash: string;
  }) => Effect.Effect<boolean, IdentityError>;
  readonly findRecoveryAdmin: (
    userId: string
  ) => Effect.Effect<{ institutionId: bigint | null } | null, IdentityError>;
  readonly findRecoveryTarget: (input: {
    email: string;
    institutionId: bigint | null;
  }) => Effect.Effect<RecoveryTarget | null, IdentityError>;
  readonly storeRecoveryChallenge: (input: {
    createdAt: Date;
    expiresAt: Date;
    identifier: string;
    previousIdentifierPrefix: string;
    userId: bigint;
  }) => Effect.Effect<void, IdentityError>;
  readonly enqueueRecoveryEmail: (input: {
    email: string;
    link: string;
    subject: string;
    temporaryPassword: string;
    text: string;
    userId: bigint;
  }) => Effect.Effect<void, IdentityError>;
  readonly findRecoveryChallenge: (input: {
    identifier: string;
    now: Date;
  }) => Effect.Effect<RecoveryChallenge | null, IdentityError>;
  readonly replaceRecoveryCredential: (input: {
    challengeId: bigint;
    createdAt: Date;
    identifier: string;
    now: Date;
    passwordHash: string;
    resetPasswordPrefix: string;
    userId: bigint;
  }) => Effect.Effect<RecoveryCredentialTarget | null, IdentityError>;
  readonly storeMfaEnrollmentSetup: (input: {
    expiresAt: Date;
    identifier: string;
    value: string;
  }) => Effect.Effect<void, IdentityError>;
  readonly readMfaEnrollmentSetup: (input: {
    identifier: string;
    now: Date;
  }) => Effect.Effect<string | null, IdentityError>;
  readonly deleteMfaEnrollmentSetup: (
    identifier: string
  ) => Effect.Effect<void, IdentityError>;
}

export class IdentityRepository extends Context.Service<
  IdentityRepository,
  IdentityRepositoryContract
>()("catalyst-v2/identity/IdentityRepository") {}
