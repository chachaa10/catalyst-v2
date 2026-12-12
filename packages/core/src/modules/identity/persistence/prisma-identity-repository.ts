import { randomUUID } from "node:crypto";

import type { Database } from "@catalyst-v2/db";
import { parseFullName } from "@catalyst-v2/db";
import { UserRole as DatabaseUserRole } from "@catalyst-v2/db/generated";
import type { UserRole } from "@catalyst-v2/db/generated";
import { trimReason } from "@core/modules/audit/domain/audit";
import { appendAuditRow } from "@core/modules/audit/persistence/prisma-audit-repository";
import type { IdentityRepository } from "@core/modules/identity/application/ports/identity-repository";
import type { PermissionGrant } from "@core/modules/identity/domain/permissions";
import {
  defaultGrantsFor,
  grantKey,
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
import { databaseError } from "@core/shared/errors";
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

const scopeFor = async (
  db: ScopeDb,
  user: IdentityUser
): Promise<{ scopeId: string | null; scopeType: ScopeType }> => {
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

const toAssignment = async (
  db: ScopeDb,
  user: IdentityUser
): Promise<RoleAssignment> => {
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

const staffScope = (
  user: IdentityUser
): { scopeId: string | null; scopeType: ScopeType } => {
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

const toStaffAccount = (user: IdentityUser): StaffAccount => {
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

const permissionStorageError = () =>
  Effect.fail(
    databaseError("Permission changes cannot be stored in the current schema.")
  );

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
      Effect.succeed(defaultGrantRows(role).filter((row) => row.allowed)),

    listGrants: Effect.succeed(allGrantRows()),

    saveGrants: () => permissionStorageError(),

    publishGrants: () => permissionStorageError(),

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
  }) satisfies IdentityRepository["Service"];
