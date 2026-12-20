import { randomUUID } from "node:crypto";

import { parseFullName } from "@catalyst-v2/db";
import { UserRole as DatabaseUserRole } from "@catalyst-v2/db/generated";
import type { UserRole } from "@catalyst-v2/db/generated";
import { appendAuditRow, trimReason } from "@core/modules/audit/audit.public";
import {
  identityDatabaseError,
  identityNotFoundError,
  identityValidationError,
  isIdentityError,
} from "@core/modules/identity/application/identity-errors";
import type { IdentityDatabaseReason } from "@core/modules/identity/application/identity-errors";
import type { IdentityRepository } from "@core/modules/identity/application/ports/identity-repository";
import type {
  PermissionGrant,
  PermissionGrantRow,
} from "@core/modules/identity/domain/permissions";
import {
  blocksAdminLockout,
  defaultGrantsFor,
  grantKey,
  isPermissionAction,
  isPermissionResource,
  permissionActions,
  permissionResources,
} from "@core/modules/identity/domain/permissions";
import type {
  GrantKey,
  NewRoleAssignment,
  RoleAssignment,
} from "@core/modules/identity/domain/role-assignment";
import type {
  NewInvitation,
  StaffAccount,
  StaffInvitation,
} from "@core/modules/identity/domain/staff";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { decodeRow } from "@core/shared/persistence-row";
import type { Role, ScopeType } from "@core/shared/roles";
import { roles } from "@core/shared/roles";
import type {
  DatabaseClient,
  TransactionService,
} from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

import {
  accountSecurityRowSchema,
  companyScopeRowSchema,
  idRowSchema,
  identityUserSchema,
  invitedUserRowSchema,
  permissionGrantRowSchema,
  programScopeRowSchema,
  sessionSecurityRowSchema,
  sessionTargetRowSchema,
} from "./identity-row-schemas";

const roleToDomain: Record<UserRole, Role> = {
  admin: "admin",
  adviser: "adviser",
  company_manager: "company_manager",
  employer: "employer",
  student: "student",
};

const roleToDatabase: Record<Role, UserRole> = {
  admin: DatabaseUserRole.admin,
  adviser: DatabaseUserRole.adviser,
  company_manager: DatabaseUserRole.company_manager,
  employer: DatabaseUserRole.employer,
  student: DatabaseUserRole.student,
};

const staffRoleValues: UserRole[] = [
  DatabaseUserRole.admin,
  DatabaseUserRole.adviser,
  DatabaseUserRole.company_manager,
];

const asIdentityError = (cause: unknown, reason: IdentityDatabaseReason) =>
  isIdentityError(cause) ? cause : identityDatabaseError(reason, cause);

const sessionSelect = {
  createdAt: true,
  expiresAt: true,
  id: true,
  ipAddress: true,
  token: true,
  userAgent: true,
} as const;

const defaultSets = new Map<Role, Set<PermissionGrant>>(
  roles.map((role) => [role, new Set(defaultGrantsFor(role))])
);

const defaultGrantRows = (role: Role) =>
  permissionResources.flatMap((resource) =>
    permissionActions.map((action) => ({
      action,
      allowed: defaultSets.get(role)?.has(grantKey(resource, action)) ?? false,
      resource,
      role,
    }))
  );

const allGrantRows = () => roles.flatMap((role) => defaultGrantRows(role));

interface IdentityUser {
  banned: boolean;
  createdAt: Date;
  email: string;
  id: bigint;
  institution: { slug: string } | null;
  institutionId: bigint | null;
  name: string;
  role: UserRole;
  slug: string;
  status: string;
  updatedAt: Date;
}

const userSelect = {
  banned: true,
  createdAt: true,
  email: true,
  id: true,
  institution: { select: { slug: true } },
  institutionId: true,
  name: true,
  role: true,
  slug: true,
  status: true,
  updatedAt: true,
} as const;

const userWhere = (userId: string) =>
  isNumericId(userId) ? { id: toBigIntId(userId) ?? -1n } : { slug: userId };

const findUser = async (db: DatabaseClient, userId: string) => {
  const row = await db.user.findFirst({
    select: userSelect,
    where: userWhere(userId),
  });

  return row === null ? null : decodeRow(identityUserSchema, row);
};

const isActiveUser = (user: IdentityUser) =>
  !user.banned &&
  (user.status === "active" || user.status === "pending_activation");

const stateOf = (user: IdentityUser) => {
  if (user.status === "deactivated" || user.status === "archived") {
    return "deactivated";
  }

  return user.status === "pending_activation" ? "invited" : "active";
};

const deactivatedAtOf = (user: IdentityUser) =>
  stateOf(user) === "deactivated" ? user.updatedAt : null;

type ScopeDb = Pick<DatabaseClient, "company" | "enrollment">;

const companyScope = async (db: ScopeDb, user: IdentityUser) => {
  const company = await db.company.findFirst({
    select: { slug: true },
    where: { archivedAt: null, employerUserId: user.id },
  });

  return {
    scopeId:
      company === null ? null : decodeRow(companyScopeRowSchema, company).slug,
    scopeType: "company" as const,
  };
};

const programScope = async (db: ScopeDb, user: IdentityUser) => {
  const enrollment = await db.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: { program: { select: { slug: true } } },
    where: { status: "enrolled", studentId: user.id },
  });

  return {
    scopeId:
      enrollment === null
        ? null
        : decodeRow(programScopeRowSchema, enrollment).program.slug,
    scopeType: "program" as const,
  };
};

interface UserScope {
  scopeId: string | null;
  scopeType: ScopeType;
}

const scopeFor: (
  db: ScopeDb,
  user: IdentityUser
) => Promise<UserScope> = async (db, user) => {
  const role = roleToDomain[user.role];

  if (role === "admin") {
    return { scopeId: null, scopeType: "global" };
  }

  if (role === "employer") {
    return await companyScope(db, user);
  }

  if (role === "student") {
    return await programScope(db, user);
  }

  return {
    scopeId: user.institution?.slug ?? null,
    scopeType: "institution",
  };
};

const toAssignment: (
  db: ScopeDb,
  user: IdentityUser
) => Promise<RoleAssignment> = async (db, user) => {
  const scope = await scopeFor(db, user);

  return {
    grantedAt: user.createdAt,
    grantedBy: String(user.id),
    id: user.slug,
    revokedAt: null,
    role: roleToDomain[user.role],
    scopeId: scope.scopeId,
    scopeType: scope.scopeType,
    userId: String(user.id),
  };
};

const staffScope: (user: IdentityUser) => UserScope = (user) => {
  const role = roleToDomain[user.role];

  if (role === "admin") {
    return { scopeId: null, scopeType: "global" };
  }

  if (role === "employer") {
    return { scopeId: null, scopeType: "company" };
  }

  return {
    scopeId: user.institution?.slug ?? null,
    scopeType: "institution",
  };
};

const toStaffAccount: (userInput: IdentityUser) => StaffAccount = (
  userInput
) => {
  const user = decodeRow(identityUserSchema, userInput);
  const scope = staffScope(user);

  return {
    deactivatedAt: deactivatedAtOf(user),
    email: user.email,
    id: String(user.id),
    name: user.name,
    role: roleToDomain[user.role],
    scopeId: scope.scopeId,
    scopeType: scope.scopeType,
    state: stateOf(user),
  };
};

const accountAuditData = (input: {
  actorId: string;
  actorRole: string;
  active: boolean;
  reason: string | null;
  userId: string;
}) => ({
  action: input.active ? "account.reactivated" : "account.deactivated",
  actorId: input.actorId,
  actorRole: input.actorRole,
  outcome: input.active ? ("done" as const) : ("done" as const),
  reason: trimReason(input.reason),
  targetId: input.userId,
  targetType: "account",
});

const grantRowKey = (row: { action: string; resource: string; role: string }) =>
  `${row.role}:${row.resource}:${row.action}`;

const mergeGrantRows = (
  stored: readonly PermissionGrantRow[],
  overrides: readonly PermissionGrantRow[] = []
) => {
  const byKey = new Map<string, PermissionGrantRow>();

  for (const row of [...stored, ...overrides]) {
    byKey.set(grantRowKey(row), row);
  }

  return allGrantRows().map((row) => byKey.get(grantRowKey(row)) ?? row);
};

const dedupeGrantRows = (rows: readonly PermissionGrantRow[]) => {
  const byKey = new Map<string, PermissionGrantRow>();

  for (const row of rows) {
    byKey.set(grantRowKey(row), row);
  }

  return [...byKey.values()];
};

const loadGrantRows = async (
  client: Pick<DatabaseClient, "permissionGrant">
) => {
  const stored = (await client.permissionGrant.findMany()).map((row) =>
    decodeRow(permissionGrantRowSchema, row)
  );

  return mergeGrantRows(
    stored.flatMap((row) =>
      isPermissionResource(row.resource) && isPermissionAction(row.action)
        ? [
            {
              action: row.action,
              allowed: row.allowed,
              resource: row.resource,
              role: roleToDomain[row.role],
            } satisfies PermissionGrantRow,
          ]
        : []
    )
  );
};

const upsertGrantRows = async (
  client: Pick<DatabaseClient, "permissionGrant">,
  rows: readonly PermissionGrantRow[]
) => {
  await Promise.all(
    rows.map(
      async (row) =>
        await client.permissionGrant.upsert({
          create: {
            action: row.action,
            allowed: row.allowed,
            resource: row.resource,
            role: roleToDatabase[row.role],
          },
          update: { allowed: row.allowed },
          where: {
            role_resource_action: {
              action: row.action,
              resource: row.resource,
              role: roleToDatabase[row.role],
            },
          },
        })
    )
  );
};

const writeGrantRows = async (
  client: Pick<DatabaseClient, "auditLog" | "permissionGrant">,
  input: {
    action: string;
    actorId: string;
    actorRole: string;
    rows: readonly PermissionGrantRow[];
  }
) => {
  const rows = dedupeGrantRows(input.rows);

  await upsertGrantRows(client, rows);
  await appendAuditRow(client, {
    action: input.action,
    actorId: input.actorId,
    actorRole: input.actorRole,
    metadata: { count: rows.length },
    outcome: "done",
    targetId: null,
    targetType: "permission",
  });
};

const grantsChanged = (
  effective: readonly PermissionGrantRow[],
  rows: readonly PermissionGrantRow[]
) => {
  const byKey = new Map(
    effective.map((row) => [grantRowKey(row), row.allowed])
  );

  return dedupeGrantRows(rows).some(
    (row) => byKey.get(grantRowKey(row)) !== row.allowed
  );
};

type DirectIdentityRepository = {
  [
    K in keyof IdentityRepository["Service"]
  ]: IdentityRepository["Service"][K] extends (
    ...args: infer A
  ) => Effect.Effect<infer O, infer E, TransactionService>
    ? (...args: A) => Effect.Effect<O, E>
    : IdentityRepository["Service"][K] extends Effect.Effect<
          infer O,
          infer E,
          TransactionService
        >
      ? Effect.Effect<O, E>
      : never;
};

const createIdentityRepositoryFor = (db: DatabaseClient) =>
  ({
    createAssignment: (input: NewRoleAssignment) =>
      Effect.tryPromise({
        catch: (cause) => asIdentityError(cause, "could_not_assign_the_role"),
        try: async () =>
          await (async () => {
            const userRow = await db.user.findFirst({
              select: userSelect,
              where: userWhere(input.userId),
            });

            if (userRow === null) {
              throw identityNotFoundError("user_not_found");
            }

            const user = decodeRow(identityUserSchema, userRow);

            const updated = decodeRow(
              identityUserSchema,
              await db.user.update({
                data: { role: roleToDatabase[input.role] },
                select: userSelect,
                where: { id: user.id },
              })
            );

            if (input.role === "adviser" || input.role === "company_manager") {
              await db.staffProfile.upsert({
                create: {
                  slug: randomUUID(),
                  userId: user.id,
                },
                update: {},
                where: { userId: user.id },
              });
            }

            await appendAuditRow(db, {
              action: "identity.role.assign",
              actorId: input.grantedBy,
              actorRole: "admin",
              metadata: {
                role: input.role,
                scopeId: input.scopeId ?? "",
                scopeType: input.scopeType,
              },
              outcome: "done",
              targetId: input.userId,
              targetType: "user",
            });

            return await toAssignment(db, updated);
          })(),
      }),

    findActiveByUser: (userId) =>
      Effect.tryPromise({
        catch: () =>
          identityDatabaseError("could_not_read_the_role_assignment"),
        try: async () => {
          const user = await findUser(db, userId);

          if (user === null || !isActiveUser(user)) {
            return null;
          }

          return await toAssignment(db, user);
        },
      }),

    findActiveGrant: (key: GrantKey) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_read_the_role_grant"),
        try: async () => {
          const user = await findUser(db, key.userId);

          if (user === null || !isActiveUser(user)) {
            return null;
          }

          if (roleToDomain[user.role] !== key.role) {
            return null;
          }

          const assignment = await toAssignment(db, user);

          return assignment.scopeType === key.scopeType &&
            assignment.scopeId === key.scopeId
            ? assignment
            : null;
        },
      }),

    grantsForRole: (role) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_read_the_permissions"),
        try: async () => {
          const rows = await loadGrantRows(db);

          return rows.filter((row) => row.role === role && row.allowed);
        },
      }),

    listGrants: Effect.tryPromise({
      catch: () => identityDatabaseError("could_not_read_the_permissions"),
      try: async () => await loadGrantRows(db),
    }),

    saveGrants: (input) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_save_the_permissions"),
        try: async () => {
          const rows = mergeGrantRows(await loadGrantRows(db), input.rows);

          await (async () => {
            await writeGrantRows(db, {
              action: "identity.permission.save",
              actorId: input.actorId,
              actorRole: input.actorRole,
              rows: input.rows,
            });
          })();

          return rows;
        },
      }),

    publishGrants: (input) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_publish_the_permissions"),
        try: async () => {
          const effective = await loadGrantRows(db);
          const candidate = mergeGrantRows(effective, input.rows);

          if (blocksAdminLockout(candidate)) {
            return { rows: effective, status: "lockout" as const };
          }

          if (!grantsChanged(effective, input.rows)) {
            return { rows: effective, status: "unchanged" as const };
          }

          await (async () => {
            await writeGrantRows(db, {
              action: "identity.permission.publish",
              actorId: input.actorId,
              actorRole: input.actorRole,
              rows: input.rows,
            });
          })();

          return { rows: candidate, status: "changed" as const };
        },
      }),

    userExists: (userId) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_read_the_user"),
        try: async () => (await findUser(db, userId)) !== null,
      }),

    listStaff: (role) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_read_the_staff_accounts"),
        try: async () => {
          const users = await db.user.findMany({
            orderBy: { name: "asc" },
            select: userSelect,
            where: {
              role:
                role === null ? { in: staffRoleValues } : roleToDatabase[role],
            },
          });

          return users.map(toStaffAccount);
        },
      }),

    getStaffAccount: (userId) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_read_the_account"),
        try: async () => {
          const user = await findUser(db, userId);

          return user === null
            ? null
            : {
                deactivatedAt: deactivatedAtOf(user),
                email: user.email,
                id: String(user.id),
                name: user.name,
                roles: [roleToDomain[user.role]],
              };
        },
      }),

    countActiveAdmins: Effect.tryPromise({
      catch: () => identityDatabaseError("could_not_count_the_admins"),
      try: async () =>
        await db.user.count({
          where: { role: DatabaseUserRole.admin, status: "active" },
        }),
    }),

    hasUserWithEmail: (email) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_read_the_user"),
        try: async () =>
          (await db.user.count({
            where: { email: { equals: email, mode: "insensitive" } },
          })) > 0,
      }),

    hasPendingInvitation: () => Effect.succeed(false),

    createInvitation: (input: NewInvitation) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_create_the_invitation"),
        try: async () =>
          await (async () => {
            const parsed = parseFullName(input.name);
            const givenName = parsed?.givenName ?? input.name;
            const surname = parsed?.surname ?? input.name;

            const user = decodeRow(
              invitedUserRowSchema,
              await db.user.create({
                data: {
                  email: input.email,
                  givenName,
                  invitationTokenExpiresAt: input.expiresAt,
                  invitationTokenHash: input.tokenHash,
                  middleName: parsed?.middleName ?? null,
                  mustChangePassword: true,
                  name: input.name,
                  role: roleToDatabase[input.role],
                  slug: randomUUID(),
                  status: "pending_activation",
                  surname,
                },
                select: { email: true, id: true, name: true, role: true },
              })
            );

            if (input.role === "adviser" || input.role === "company_manager") {
              await db.staffProfile.create({
                data: { slug: randomUUID(), userId: user.id },
              });
            }

            await appendAuditRow(db, {
              action: "identity.staff.invite",
              actorId: input.invitedBy,
              actorRole: "admin",
              metadata: { role: input.role },
              outcome: "done",
              targetId: String(user.id),
              targetType: "user",
            });

            return {
              email: user.email,
              expiresAt: input.expiresAt,
              id: String(user.id),
              name: user.name ?? user.email,
              role: roleToDomain[user.role],
            } satisfies StaffInvitation;
          })(),
      }),

    setAccountActive: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asIdentityError(cause, "could_not_change_the_account"),
        try: async () => {
          await (async () => {
            const userRow = await db.user.findFirst({
              select: { id: true },
              where: userWhere(input.userId),
            });

            if (userRow === null) {
              throw identityNotFoundError("user_not_found");
            }

            const user = decodeRow(idRowSchema, userRow);

            await db.user.update({
              data: {
                banned: !input.active,
                status: input.active ? "active" : "deactivated",
              },
              where: { id: user.id },
            });

            if (!input.active) {
              await db.session.deleteMany({ where: { userId: user.id } });
            }

            await appendAuditRow(db, accountAuditData(input));
          })();
        },
      }),

    getAccountSecurity: (input) =>
      Effect.tryPromise({
        catch: () =>
          identityDatabaseError("could_not_read_the_account_security"),
        try: async () => {
          const userRow = await db.user.findFirst({
            select: {
              email: true,
              emailVerified: true,
              id: true,
              status: true,
              twoFactorEnabled: true,
            },
            where: userWhere(input.userId),
          });

          if (userRow === null) {
            return null;
          }

          const user = decodeRow(accountSecurityRowSchema, userRow);

          const sessions = (
            await db.session.findMany({
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: sessionSelect,
              where: { expiresAt: { gt: input.now }, userId: user.id },
            })
          ).map((row) => decodeRow(sessionSecurityRowSchema, row));

          return {
            email: user.email,
            emailVerified: user.emailVerified,
            sessions: sessions.map((session) => ({
              createdAt: session.createdAt.toISOString(),
              expiresAt: session.expiresAt.toISOString(),
              id: String(session.id),
              ipAddress: session.ipAddress,
              isCurrent:
                input.currentSessionToken.length > 0 &&
                session.token === input.currentSessionToken,
              userAgent: session.userAgent,
            })),
            status: user.status,
            twoFactorEnabled: user.twoFactorEnabled,
          };
        },
      }),

    revokeAccountSession: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asIdentityError(cause, "could_not_sign_out_the_session"),
        try: async () =>
          await (async () => {
            const actorId = toBigIntId(input.actorId);
            const sessionId = toBigIntId(input.sessionId);

            if (actorId === null || sessionId === null) {
              throw identityValidationError("choose_a_session_to_sign_out");
            }

            const targetRow = await db.session.findFirst({
              select: {
                id: true,
                ipAddress: true,
                token: true,
                userAgent: true,
              },
              where: {
                expiresAt: { gt: input.now },
                id: sessionId,
                userId: actorId,
              },
            });

            if (targetRow === null) {
              throw identityNotFoundError("that_session_is_no_longer_active");
            }

            const target = decodeRow(sessionTargetRowSchema, targetRow);

            if (target.token === input.currentSessionToken) {
              throw identityValidationError(
                "use_sign_out_to_end_the_current_session_this_session_cannot_be_signed_out_here"
              );
            }

            await db.session.delete({ where: { id: target.id } });

            await appendAuditRow(db, {
              action: "account.session_revoke",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { sessionId: String(target.id) },
              outcome: "done",
              targetId: input.actorId,
              targetType: "user",
            });

            return {
              id: String(target.id),
              ipAddress: target.ipAddress,
              userAgent: target.userAgent,
            };
          })(),
      }),

    revokeOtherAccountSessions: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asIdentityError(cause, "could_not_sign_out_the_other_sessions"),
        try: async () =>
          await (async () => {
            const actorId = toBigIntId(input.actorId);

            if (actorId === null) {
              throw identityValidationError(
                "sign_in_again_to_manage_your_sessions"
              );
            }

            const deleted = await db.session.deleteMany({
              where: {
                token: { not: input.currentSessionToken },
                userId: actorId,
              },
            });

            await appendAuditRow(db, {
              action: "account.sessions_revoke",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { revoked: deleted.count },
              outcome: "done",
              targetId: input.actorId,
              targetType: "user",
            });

            return { revoked: deleted.count };
          })(),
      }),
  }) satisfies DirectIdentityRepository;

const runOnRepository = <A, E>(
  use: (
    repository: IdentityRepository["Service"]
  ) => Effect.Effect<A, E, TransactionService>
) => withActiveDatabase((db) => use(createIdentityRepositoryFor(db)));

const createActiveIdentityRepository = (): IdentityRepository["Service"] => {
  const repository: IdentityRepository["Service"] = {
    createAssignment: (input) =>
      runOnRepository((repo) => repo.createAssignment(input)),
    findActiveByUser: (userId) =>
      runOnRepository((repo) => repo.findActiveByUser(userId)),
    findActiveGrant: (key) =>
      runOnRepository((repo) => repo.findActiveGrant(key)),
    grantsForRole: (role) =>
      runOnRepository((repo) => repo.grantsForRole(role)),
    listGrants: runOnRepository((repo) => repo.listGrants),
    saveGrants: (input) => runOnRepository((repo) => repo.saveGrants(input)),
    publishGrants: (input) =>
      runOnRepository((repo) => repo.publishGrants(input)),
    userExists: (userId) => runOnRepository((repo) => repo.userExists(userId)),
    listStaff: (role) => runOnRepository((repo) => repo.listStaff(role)),
    getStaffAccount: (userId) =>
      runOnRepository((repo) => repo.getStaffAccount(userId)),
    countActiveAdmins: runOnRepository((repo) => repo.countActiveAdmins),
    hasUserWithEmail: (email) =>
      runOnRepository((repo) => repo.hasUserWithEmail(email)),
    hasPendingInvitation: (email) =>
      runOnRepository((repo) => repo.hasPendingInvitation(email)),
    createInvitation: (input) =>
      runOnRepository((repo) => repo.createInvitation(input)),
    setAccountActive: (input) =>
      runOnRepository((repo) => repo.setAccountActive(input)),
    getAccountSecurity: (input) =>
      runOnRepository((repo) => repo.getAccountSecurity(input)),
    revokeAccountSession: (input) =>
      runOnRepository((repo) => repo.revokeAccountSession(input)),
    revokeOtherAccountSessions: (input) =>
      runOnRepository((repo) => repo.revokeOtherAccountSessions(input)),
  };

  return repository;
};

export function createPrismaIdentityRepository(): IdentityRepository["Service"];
export function createPrismaIdentityRepository(
  db: DatabaseClient
): DirectIdentityRepository;
export function createPrismaIdentityRepository(db?: DatabaseClient) {
  return db === undefined
    ? createActiveIdentityRepository()
    : createIdentityRepositoryFor(db);
}
