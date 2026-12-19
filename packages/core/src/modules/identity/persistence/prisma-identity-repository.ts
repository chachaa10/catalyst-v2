import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import { parseFullName } from "@catalyst-v2/db";
import { UserRole as DatabaseUserRole } from "@catalyst-v2/db/generated";
import type { UserRole } from "@catalyst-v2/db/generated";
import { trimReason } from "@core/modules/audit/domain/audit";
import { appendAuditRow } from "@core/modules/audit/persistence/prisma-audit-repository";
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
import {
  AppError,
  databaseError,
  notFoundError,
  validationError,
} from "@core/shared/errors";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import type { Role, ScopeType } from "@core/shared/roles";
import { roles } from "@core/shared/roles";
import { Effect } from "effect";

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

const throwAppError: (error: AppError) => never = (error) => {
  const failure = new Error(error.message);

  Object.setPrototypeOf(failure, AppError.prototype);

  throw Object.assign(failure, error);
};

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

const findUser = async (db: Database, userId: string) =>
  await db.user.findFirst({ select: userSelect, where: userWhere(userId) });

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

type ScopeDb = Pick<Database, "company" | "enrollment">;

const companyScope = async (db: ScopeDb, user: IdentityUser) => {
  const company = await db.company.findFirst({
    select: { slug: true },
    where: { archivedAt: null, employerUserId: user.id },
  });

  return { scopeId: company?.slug ?? null, scopeType: "company" as const };
};

const programScope = async (db: ScopeDb, user: IdentityUser) => {
  const enrollment = await db.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: { program: { select: { slug: true } } },
    where: { status: "enrolled", studentId: user.id },
  });

  return {
    scopeId: enrollment?.program.slug ?? null,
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

const toStaffAccount: (user: IdentityUser) => StaffAccount = (user) => {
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

const loadGrantRows = async (client: Pick<Database, "permissionGrant">) => {
  const stored = await client.permissionGrant.findMany();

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
  client: Pick<Database, "permissionGrant">,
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
  client: Pick<Database, "auditLog" | "permissionGrant">,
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

export const createPrismaIdentityRepository = (db: Database) =>
  ({
    createAssignment: (input: NewRoleAssignment) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not assign the role."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const user = await tx.user.findFirst({
              select: userSelect,
              where: userWhere(input.userId),
            });

            if (user === null) {
              throw new Error("User not found");
            }

            const updated = await tx.user.update({
              data: { role: roleToDatabase[input.role] },
              select: userSelect,
              where: { id: user.id },
            });

            if (input.role === "adviser" || input.role === "company_manager") {
              await tx.staffProfile.upsert({
                create: {
                  slug: randomUUID(),
                  userId: user.id,
                },
                update: {},
                where: { userId: user.id },
              });
            }

            await appendAuditRow(tx, {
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

            return await toAssignment(tx, updated);
          }),
      }),

    findActiveByUser: (userId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the role assignment."),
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
        catch: () => databaseError("Could not read the role grant."),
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
        catch: () => databaseError("Could not read the permissions."),
        try: async () => {
          const rows = await loadGrantRows(db);

          return rows.filter((row) => row.role === role && row.allowed);
        },
      }),

    listGrants: Effect.tryPromise({
      catch: () => databaseError("Could not read the permissions."),
      try: async () => await loadGrantRows(db),
    }),

    saveGrants: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not save the permissions."),
        try: async () => {
          const rows = mergeGrantRows(await loadGrantRows(db), input.rows);

          await db.$transaction(async (tx) => {
            await writeGrantRows(tx, {
              action: "identity.permission.save",
              actorId: input.actorId,
              actorRole: input.actorRole,
              rows: input.rows,
            });
          });

          return rows;
        },
      }),

    publishGrants: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not publish the permissions."),
        try: async () => {
          const effective = await loadGrantRows(db);
          const candidate = mergeGrantRows(effective, input.rows);

          if (blocksAdminLockout(candidate)) {
            return { rows: effective, status: "lockout" as const };
          }

          if (!grantsChanged(effective, input.rows)) {
            return { rows: effective, status: "unchanged" as const };
          }

          await db.$transaction(async (tx) => {
            await writeGrantRows(tx, {
              action: "identity.permission.publish",
              actorId: input.actorId,
              actorRole: input.actorRole,
              rows: input.rows,
            });
          });

          return { rows: candidate, status: "changed" as const };
        },
      }),

    userExists: (userId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the user."),
        try: async () => (await findUser(db, userId)) !== null,
      }),

    listStaff: (role) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the staff accounts."),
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
        catch: () => databaseError("Could not read the account."),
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
      catch: () => databaseError("Could not count the admins."),
      try: async () =>
        await db.user.count({
          where: { role: DatabaseUserRole.admin, status: "active" },
        }),
    }),

    hasUserWithEmail: (email) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the user."),
        try: async () =>
          (await db.user.count({
            where: { email: { equals: email, mode: "insensitive" } },
          })) > 0,
      }),

    hasPendingInvitation: () => Effect.succeed(false),

    createInvitation: (input: NewInvitation) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not create the invitation."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const parsed = parseFullName(input.name);
            const givenName = parsed?.givenName ?? input.name;
            const surname = parsed?.surname ?? input.name;

            const user = await tx.user.create({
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
            });

            if (input.role === "adviser" || input.role === "company_manager") {
              await tx.staffProfile.create({
                data: { slug: randomUUID(), userId: user.id },
              });
            }

            await appendAuditRow(tx, {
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
          }),
      }),

    setAccountActive: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not change the account."),
        try: async () => {
          await db.$transaction(async (tx) => {
            const user = await tx.user.findFirst({
              select: { id: true },
              where: userWhere(input.userId),
            });

            if (user === null) {
              throw new Error("User not found");
            }

            await tx.user.update({
              data: {
                banned: !input.active,
                status: input.active ? "active" : "deactivated",
              },
              where: { id: user.id },
            });

            if (!input.active) {
              await tx.session.deleteMany({ where: { userId: user.id } });
            }

            await appendAuditRow(tx, accountAuditData(input));
          });
        },
      }),

    getAccountSecurity: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the account security."),
        try: async () => {
          const user = await db.user.findFirst({
            select: {
              email: true,
              emailVerified: true,
              id: true,
              status: true,
              twoFactorEnabled: true,
            },
            where: userWhere(input.userId),
          });

          if (user === null) {
            return null;
          }

          const sessions = await db.session.findMany({
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: sessionSelect,
            where: { expiresAt: { gt: input.now }, userId: user.id },
          });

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
          cause instanceof AppError
            ? cause
            : databaseError("Could not sign out the session."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const actorId = toBigIntId(input.actorId);
            const sessionId = toBigIntId(input.sessionId);

            if (actorId === null || sessionId === null) {
              throwAppError(validationError("Choose a session to sign out."));
            }

            const target = await tx.session.findFirst({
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

            if (target === null) {
              throwAppError(notFoundError("That session is no longer active."));
            }

            if (target.token === input.currentSessionToken) {
              throwAppError(
                validationError(
                  "Use Sign out to end the current session. This session cannot be signed out here."
                )
              );
            }

            await tx.session.delete({ where: { id: target.id } });

            await appendAuditRow(tx, {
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
          }),
      }),

    revokeOtherAccountSessions: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not sign out the other sessions."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const actorId = toBigIntId(input.actorId);

            if (actorId === null) {
              throwAppError(
                validationError("Sign in again to manage your sessions.")
              );
            }

            const deleted = await tx.session.deleteMany({
              where: {
                token: { not: input.currentSessionToken },
                userId: actorId,
              },
            });

            await appendAuditRow(tx, {
              action: "account.sessions_revoke",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { revoked: deleted.count },
              outcome: "done",
              targetId: input.actorId,
              targetType: "user",
            });

            return { revoked: deleted.count };
          }),
      }),
  }) satisfies IdentityRepository["Service"];
