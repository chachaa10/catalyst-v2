import type { Database } from "@catalyst-v2/db";
import {
  RoleScope,
  UserRole as DatabaseUserRole,
  UserState,
} from "@catalyst-v2/db/generated";
import type {
  UserRole,
  UserRoleAssignment as UserRoleAssignmentRow,
} from "@catalyst-v2/db/generated";
import { trimReason } from "@core/modules/audit/domain/audit";
import type { IdentityRepository } from "@core/modules/identity/application/ports/identity-repository";
import type {
  PermissionGrantRow,
  PermissionGrant,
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
} from "@core/modules/identity/domain/role-assignment";
import type {
  NewInvitation,
  StaffAccount,
  StaffAccountState,
  StaffInvitation,
} from "@core/modules/identity/domain/staff";
import { databaseError } from "@core/shared/errors";
import type { Role, ScopeType } from "@core/shared/roles";
import { roles } from "@core/shared/roles";
import { DateTime, Effect } from "effect";

const roleToDomain: Record<UserRole, Role> = {
  ADMIN: "admin",
  ADVISER: "adviser",
  AUDITOR: "auditor",
  EMPLOYER: "employer",
  STUDENT: "student",
};

const SECTION_SCOPE: RoleScope = RoleScope.SECTION;

const scopeToDomain: Record<RoleScope, ScopeType> = {
  COHORT: "cohort",
  COMPANY: "company",
  GLOBAL: "global",
  INSTITUTION: "institution",
  PROGRAM: "program",
  SECTION: "section",
};

const roleToDatabase: Record<Role, UserRole> = {
  admin: DatabaseUserRole.ADMIN,
  adviser: DatabaseUserRole.ADVISER,
  auditor: DatabaseUserRole.AUDITOR,
  employer: DatabaseUserRole.EMPLOYER,
  student: DatabaseUserRole.STUDENT,
};

const scopeToDatabase: Record<ScopeType, RoleScope> = {
  cohort: RoleScope.COHORT,
  company: RoleScope.COMPANY,
  global: RoleScope.GLOBAL,
  institution: RoleScope.INSTITUTION,
  program: RoleScope.PROGRAM,
  section: SECTION_SCOPE,
};

const toDomain = (row: UserRoleAssignmentRow) => ({
  grantedAt: row.grantedAt,
  grantedBy: row.grantedBy,
  id: row.id,
  revokedAt: row.revokedAt,
  role: roleToDomain[row.role],
  scopeId: row.scopeId,
  scopeType: scopeToDomain[row.scopeType],
  userId: row.userId,
});

const toGrantRow = (row: {
  allowed: boolean;
  permission: { action: string; resource: string };
  role: UserRole;
}) => {
  if (
    !isPermissionAction(row.permission.action) ||
    !isPermissionResource(row.permission.resource)
  ) {
    throw new Error("A stored permission cell is unknown.");
  }

  return {
    action: row.permission.action,
    allowed: row.allowed,
    resource: row.permission.resource,
    role: roleToDomain[row.role],
  };
};

const defaultSets = new Map<Role, Set<PermissionGrant>>(
  roles.map((role) => [role, new Set(defaultGrantsFor(role))])
);

const staffRoleValues = [
  DatabaseUserRole.ADMIN,
  DatabaseUserRole.ADVISER,
  DatabaseUserRole.AUDITOR,
];

const stateOf = (deactivatedAt: Date | null) => {
  const state = deactivatedAt ? "deactivated" : "active";

  return state satisfies StaffAccountState;
};

interface StaffUserSource {
  deactivatedAt: Date | null;
  email: string;
  id: string;
  name: string;
  roleAssignments: {
    role: UserRole;
    scopeId: string | null;
    scopeType: RoleScope;
  }[];
}

const toStaffRows = (user: StaffUserSource) =>
  user.roleAssignments.map((assignment) => ({
    deactivatedAt: user.deactivatedAt,
    email: user.email,
    id: user.id,
    name: user.name,
    role: roleToDomain[assignment.role],
    scopeId: assignment.scopeId,
    scopeType: scopeToDomain[assignment.scopeType],
    state: stateOf(user.deactivatedAt),
  })) satisfies StaffAccount[];

const toInvitationRow = (row: {
  email: string;
  id: string;
  name: string | null;
  role: UserRole;
}) =>
  ({
    deactivatedAt: null,
    email: row.email,
    id: row.id,
    name: row.name ?? row.email,
    role: roleToDomain[row.role],
    scopeId: null,
    scopeType: null,
    state: "invited",
  }) satisfies StaffAccount;

type TransactionClient =
  import("@catalyst-v2/db/generated").Prisma.TransactionClient;

const ensurePermissions = async (
  tx: TransactionClient,
  permissionId: Map<string, string>,
  missing: { action: string; resource: string }[]
) => {
  if (missing.length === 0) {
    return;
  }

  await tx.permission.createMany({
    data: missing.map(({ action, resource }) => ({ action, resource })),
    skipDuplicates: true,
  });

  const refreshed = await tx.permission.findMany({
    select: { action: true, id: true, resource: true },
    where: {
      OR: missing.map(({ action, resource }) => ({ action, resource })),
    },
  });

  for (const row of refreshed) {
    permissionId.set(`${row.resource}:${row.action}`, row.id);
  }
};

const deleteStaleGrants = async (
  tx: TransactionClient,
  stale: { permissionId: string; role: UserRole }[]
) => {
  if (stale.length === 0) {
    return;
  }

  await tx.rolePermission.deleteMany({ where: { OR: stale } });
};

const createDeviationGrants = async (
  tx: TransactionClient,
  deviations: { allowed: boolean; permissionId: string; role: UserRole }[]
) => {
  if (deviations.length === 0) {
    return;
  }

  await tx.rolePermission.createMany({
    data: deviations,
    skipDuplicates: true,
  });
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
  outcome: "done",
  reason: trimReason(input.reason),
  targetId: input.userId,
  targetType: "account",
});

export const createPrismaIdentityRepository = (db: Database) =>
  ({
    createAssignment: (input: NewRoleAssignment) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not assign the role."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const row = await tx.userRoleAssignment.create({
              data: {
                grantedBy: input.grantedBy,
                role: roleToDatabase[input.role],
                scopeId: input.scopeId,
                scopeType: scopeToDatabase[input.scopeType],
                userId: input.userId,
              },
            });

            await tx.auditEvent.create({
              data: {
                action: "identity.role.assign",
                actorId: input.grantedBy,
                actorRole: "admin",
                metadata: {
                  role: input.role,
                  scopeId: input.scopeId ?? "",
                  scopeType: input.scopeType,
                },
                outcome: "success",
                targetId: input.userId,
                targetType: "user",
              },
            });

            return row;
          }),
      }).pipe(Effect.map(toDomain)),

    findActiveByUser: (userId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the role assignment."),
        try: async () =>
          await db.userRoleAssignment.findFirst({
            orderBy: { grantedAt: "desc" },
            where: { revokedAt: null, user: { deactivatedAt: null }, userId },
          }),
      }).pipe(Effect.map((row) => (row ? toDomain(row) : null))),

    findActiveGrant: (key: GrantKey) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the role grant."),
        try: async () =>
          await db.userRoleAssignment.findFirst({
            where: {
              revokedAt: null,
              role: roleToDatabase[key.role],
              scopeId: key.scopeId,
              scopeType: scopeToDatabase[key.scopeType],
              userId: key.userId,
            },
          }),
      }).pipe(Effect.map((row) => (row ? toDomain(row) : null))),

    grantsForRole: (role) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the permissions."),
        try: async () =>
          await db.rolePermission.findMany({
            include: {
              permission: { select: { action: true, resource: true } },
            },
            where: { role: roleToDatabase[role] },
          }),
      }).pipe(
        Effect.map((rows) => {
          const cells = new Map<string, boolean>(
            defaultGrantsFor(role).map((grant) => [grant, true])
          );

          for (const row of rows) {
            const { action, resource } = row.permission;

            if (!(
              isPermissionResource(resource) && isPermissionAction(action)
            )) {
              continue;
            }

            cells.set(`${resource}:${action}`, row.allowed);
          }

          return [...cells]
            .filter(([, allowed]) => allowed)
            .flatMap(([key]) => {
              const [resource, action] = key.split(":");

              if (
                resource === undefined ||
                action === undefined ||
                !isPermissionResource(resource) ||
                !isPermissionAction(action)
              ) {
                return [];
              }

              return [
                {
                  action,
                  allowed: true,
                  resource,
                  role,
                },
              ];
            });
        })
      ),

    listGrants: Effect.tryPromise({
      catch: () => databaseError("Could not read the permissions."),
      try: async () =>
        await db.rolePermission.findMany({
          include: {
            permission: { select: { action: true, resource: true } },
          },
        }),
    }).pipe(
      Effect.map((rows) =>
        rows
          .map(toGrantRow)
          .filter(
            (row) =>
              isPermissionResource(row.resource) &&
              isPermissionAction(row.action)
          )
      )
    ),

    saveGrants: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not save the permissions."),
        try: async () =>
          await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(73192041)::text AS lock`;

            const wanted = input.rows.filter(
              (row) =>
                isPermissionResource(row.resource) &&
                isPermissionAction(row.action)
            );

            const deviations = wanted.filter(
              (row) =>
                row.allowed !==
                (defaultSets
                  .get(row.role)
                  ?.has(grantKey(row.resource, row.action)) ?? false)
            );

            await tx.rolePermission.deleteMany({});

            if (deviations.length > 0) {
              const existing = await tx.permission.findMany({
                select: { action: true, id: true, resource: true },
              });

              const permissionId = new Map(
                existing.map((row) => [`${row.resource}:${row.action}`, row.id])
              );

              const missing = deviations.filter(
                (row) => !permissionId.has(`${row.resource}:${row.action}`)
              );

              if (missing.length > 0) {
                await tx.permission.createMany({
                  data: missing.map((row) => ({
                    action: row.action,
                    resource: row.resource,
                  })),
                  skipDuplicates: true,
                });

                const reloaded = await tx.permission.findMany({
                  select: { action: true, id: true, resource: true },
                });

                permissionId.clear();

                for (const row of reloaded) {
                  permissionId.set(`${row.resource}:${row.action}`, row.id);
                }
              }

              const rows = deviations.flatMap((row) => {
                const id = permissionId.get(`${row.resource}:${row.action}`);

                return id === undefined || id.length === 0
                  ? []
                  : [
                      {
                        allowed: row.allowed,
                        permissionId: id,
                        role: roleToDatabase[row.role],
                      },
                    ];
              });

              await tx.rolePermission.createMany({
                data: rows,
                skipDuplicates: true,
              });
            }

            await tx.auditEvent.create({
              data: {
                action: "permission.update",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: { cells: wanted.length },
                outcome: "done",
                targetType: "permission",
              },
            });

            const stored = await tx.rolePermission.findMany({
              include: {
                permission: { select: { action: true, resource: true } },
              },
            });

            const saved = new Map(
              stored.map((row) => [
                `${row.role}:${row.permission.resource}:${row.permission.action}`,
                row.allowed,
              ])
            );

            return roles.flatMap((role) =>
              permissionResources.flatMap((resource) =>
                permissionActions.map((action) => {
                  const key = grantKey(resource, action);

                  return {
                    action,
                    allowed:
                      saved.get(
                        `${roleToDatabase[role]}:${resource}:${action}`
                      ) ??
                      defaultSets.get(role)?.has(key) ??
                      false,
                    resource,
                    role,
                  } satisfies PermissionGrantRow;
                })
              )
            );
          }),
      }),

    publishGrants: (input) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not save the permissions."),
        try: async () =>
          await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(73192041)::text AS lock`;

            const storedRows = await tx.rolePermission.findMany({
              include: {
                permission: { select: { action: true, resource: true } },
              },
            });

            const stored = new Map(
              storedRows.map((row) => [
                `${roleToDomain[row.role]}:${row.permission.resource}:${row.permission.action}`,
                row.allowed,
              ])
            );

            const current = roles.flatMap((role) =>
              permissionResources.flatMap((resource) =>
                permissionActions.map((action) => {
                  const saved = stored.get(`${role}:${resource}:${action}`);

                  return {
                    action,
                    allowed:
                      saved ??
                      defaultSets.get(role)?.has(grantKey(resource, action)) ??
                      false,
                    resource,
                    role,
                  } satisfies PermissionGrantRow;
                })
              )
            );

            const wanted = new Map(
              input.rows.map((row) => [
                `${row.role}:${row.resource}:${row.action}`,
                row,
              ])
            );

            const next = current.map(
              (row) =>
                wanted.get(`${row.role}:${row.resource}:${row.action}`) ?? row
            );

            if (blocksAdminLockout(next)) {
              return { rows: current, status: "lockout" as const };
            }

            const changedRows = input.rows.filter((row) => {
              const key = `${row.role}:${row.resource}:${row.action}`;

              const prior =
                stored.get(key) ??
                defaultSets
                  .get(row.role)
                  ?.has(grantKey(row.resource, row.action)) ??
                false;

              return prior !== row.allowed;
            });

            if (changedRows.length === 0) {
              return { rows: current, status: "unchanged" as const };
            }

            const changedDeviations = changedRows.filter((row) => {
              const defaultAllowed =
                defaultSets
                  .get(row.role)
                  ?.has(grantKey(row.resource, row.action)) ?? false;

              return row.allowed !== defaultAllowed;
            });

            const changedPairs = [
              ...new Map(
                changedRows.map((row) => [
                  `${row.resource}:${row.action}`,
                  { action: row.action, resource: row.resource },
                ])
              ).values(),
            ];

            const permissions =
              changedPairs.length > 0
                ? await tx.permission.findMany({
                    select: { action: true, id: true, resource: true },
                    where: {
                      OR: changedPairs.map(({ action, resource }) => ({
                        action,
                        resource,
                      })),
                    },
                  })
                : [];

            const permissionId = new Map(
              permissions.map((row) => [
                `${row.resource}:${row.action}`,
                row.id,
              ])
            );

            const missing = changedDeviations.filter(
              (row) => !permissionId.has(`${row.resource}:${row.action}`)
            );

            await ensurePermissions(tx, permissionId, missing);

            const stale = changedRows.flatMap((row) => {
              const id = permissionId.get(`${row.resource}:${row.action}`);

              const defaultAllowed =
                defaultSets
                  .get(row.role)
                  ?.has(grantKey(row.resource, row.action)) ?? false;

              return id !== undefined &&
                id.length > 0 &&
                row.allowed === defaultAllowed
                ? [
                    {
                      permissionId: id,
                      role: roleToDatabase[row.role],
                    },
                  ]
                : [];
            });

            await deleteStaleGrants(tx, stale);

            const deviations = changedDeviations.flatMap((row) => {
              const id = permissionId.get(`${row.resource}:${row.action}`);

              return id === undefined || id.length === 0
                ? []
                : [
                    {
                      allowed: row.allowed,
                      permissionId: id,
                      role: roleToDatabase[row.role],
                    },
                  ];
            });

            await createDeviationGrants(tx, deviations);

            await tx.auditEvent.create({
              data: {
                action: "permission.update",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: { cells: changedRows.length },
                outcome: "done",
                targetType: "permission",
              },
            });

            return { rows: next, status: "changed" as const };
          }),
      }),

    userExists: (userId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the user."),
        try: async () =>
          await db.user.findUnique({
            select: { id: true },
            where: { id: userId },
          }),
      }).pipe(Effect.map((row) => row !== null)),

    listStaff: (role) =>
      Effect.gen(function* listStaffEffect() {
        const users = yield* Effect.tryPromise({
          catch: () => databaseError("Could not read the staff accounts."),
          try: async () =>
            await db.user.findMany({
              orderBy: { name: "asc" },
              select: {
                deactivatedAt: true,
                email: true,
                id: true,
                name: true,
                roleAssignments: {
                  select: { role: true, scopeId: true, scopeType: true },
                  where: { revokedAt: null, role: { in: staffRoleValues } },
                },
              },
              where: {
                roleAssignments: {
                  some: { revokedAt: null, role: { in: staffRoleValues } },
                },
              },
            }),
        });

        const now = yield* DateTime.nowAsDate;

        const invitations = yield* Effect.tryPromise({
          catch: () => databaseError("Could not read the invitations."),
          try: async () =>
            await db.invitation.findMany({
              orderBy: { createdAt: "desc" },
              select: { email: true, id: true, name: true, role: true },
              where: {
                expiresAt: { gt: now },
                role: { in: staffRoleValues },
                usedAt: null,
              },
            }),
        });

        const rows = [
          ...users.flatMap((user) => toStaffRows(user)),
          ...invitations.map((row) => toInvitationRow(row)),
        ];

        return role ? rows.filter((row) => row.role === role) : rows;
      }),

    getStaffAccount: (userId) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the account."),
        try: async () =>
          await db.user.findUnique({
            select: {
              deactivatedAt: true,
              email: true,
              id: true,
              name: true,
              roleAssignments: {
                select: { role: true },
                where: { revokedAt: null },
              },
            },
            where: { id: userId },
          }),
      }).pipe(
        Effect.map((row) =>
          row
            ? {
                deactivatedAt: row.deactivatedAt,
                email: row.email,
                id: row.id,
                name: row.name,
                roles: row.roleAssignments.map(
                  (assignment) => roleToDomain[assignment.role]
                ),
              }
            : null
        )
      ),

    countActiveAdmins: Effect.tryPromise({
      catch: () => databaseError("Could not count the admins."),
      try: async () =>
        await db.userRoleAssignment.count({
          where: {
            revokedAt: null,
            role: DatabaseUserRole.ADMIN,
            user: { deactivatedAt: null },
          },
        }),
    }),

    hasUserWithEmail: (email) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not read the user."),
        try: async () =>
          await db.user.findUnique({ select: { id: true }, where: { email } }),
      }).pipe(Effect.map((row) => row !== null)),

    hasPendingInvitation: (email) =>
      DateTime.nowAsDate.pipe(
        Effect.flatMap((now) =>
          Effect.tryPromise({
            catch: () => databaseError("Could not read the invitations."),
            try: async () =>
              await db.invitation.findFirst({
                select: { id: true },
                where: { email, expiresAt: { gt: now }, usedAt: null },
              }),
          }).pipe(Effect.map((row) => row !== null))
        )
      ),

    createInvitation: (input: NewInvitation) =>
      Effect.tryPromise({
        catch: () => databaseError("Could not create the invitation."),
        try: async () =>
          await db.$transaction(async (tx) => {
            const row = await tx.invitation.create({
              data: {
                email: input.email,
                expiresAt: input.expiresAt,
                invitedById: input.invitedBy,
                name: input.name,
                role: roleToDatabase[input.role],
                tokenHash: input.tokenHash,
              },
            });

            await tx.auditEvent.create({
              data: {
                action: "invitation.create",
                actorId: input.invitedBy,
                actorRole: "admin",
                metadata: { role: input.role },
                outcome: "done",
                targetId: row.id,
                targetType: "invitation",
              },
            });

            return {
              email: row.email,
              expiresAt: row.expiresAt,
              id: row.id,
              name: row.name ?? row.email,
              role: roleToDomain[row.role],
            } satisfies StaffInvitation;
          }),
      }),

    setAccountActive: (input) =>
      DateTime.nowAsDate.pipe(
        Effect.flatMap((now) =>
          Effect.tryPromise({
            catch: () => databaseError("Could not change the account."),
            try: async () => {
              await db.$transaction(async (tx) => {
                await tx.user.update({
                  data: {
                    deactivatedAt: input.active ? null : now,
                    state: input.active
                      ? UserState.active
                      : UserState.deactivated,
                  },
                  where: { id: input.userId },
                });

                if (!input.active) {
                  await tx.session.deleteMany({
                    where: { userId: input.userId },
                  });
                }

                await tx.auditEvent.create({ data: accountAuditData(input) });
              });
            },
          })
        )
      ),
  }) satisfies IdentityRepository["Service"];
