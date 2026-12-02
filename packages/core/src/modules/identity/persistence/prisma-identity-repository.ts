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
import { Effect } from "effect";

import { databaseError } from "../../../shared/errors";
import type { Role, ScopeType } from "../../../shared/roles";
import { roles } from "../../../shared/roles";
import { trimReason } from "../../audit/domain/audit";
import type { IdentityRepositoryShape } from "../application/ports/identity-repository";
import type {
  PermissionGrantRow,
  PermissionAction,
  PermissionGrant,
  PermissionResource,
} from "../domain/permissions";
import {
  blocksAdminLockout,
  defaultGrantsFor,
  grantKey,
  isPermissionAction,
  isPermissionResource,
  permissionActions,
  permissionResources,
} from "../domain/permissions";
import type {
  GrantKey,
  NewRoleAssignment,
  RoleAssignment,
} from "../domain/role-assignment";
import type {
  NewInvitation,
  StaffAccount,
  StaffAccountState,
  StaffInvitation,
} from "../domain/staff";

const roleToDomain: Record<UserRole, Role> = {
  ADMIN: "admin",
  ADVISER: "adviser",
  AUDITOR: "auditor",
  EMPLOYER: "employer",
  STUDENT: "student",
};

// Map database scope values to domain scope values.
// SAFETY: the generated client exposes SECTION as a RoleScope value. The local
// assertion keeps the scope maps exhaustive while the editor cache is stale.
const SECTION_SCOPE = "SECTION" as unknown as RoleScope;

const scopeToDomain = {
  COHORT: "cohort",
  COMPANY: "company",
  GLOBAL: "global",
  INSTITUTION: "institution",
  PROGRAM: "program",
  SECTION: "section",
} as Record<RoleScope, ScopeType>;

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

const toDomain = (row: UserRoleAssignmentRow): RoleAssignment => ({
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
}): PermissionGrantRow => ({
  action: row.permission.action as PermissionAction,
  allowed: row.allowed,
  resource: row.permission.resource as PermissionResource,
  role: roleToDomain[row.role],
});

/** The role defaults, read once. A stored row overrides one cell. */
const defaultSets = new Map<Role, Set<PermissionGrant>>(
  roles.map((role) => [role, new Set(defaultGrantsFor(role))])
);

const staffRoleValues = [
  DatabaseUserRole.ADMIN,
  DatabaseUserRole.ADVISER,
  DatabaseUserRole.AUDITOR,
];

const stateOf = (deactivatedAt: Date | null): StaffAccountState =>
  deactivatedAt ? "deactivated" : "active";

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

/** One row for each active staff role. A user can hold more than one role. */
const toStaffRows = (user: StaffUserSource): StaffAccount[] =>
  user.roleAssignments.map((assignment) => ({
    deactivatedAt: user.deactivatedAt,
    email: user.email,
    id: user.id,
    name: user.name,
    role: roleToDomain[assignment.role],
    scopeId: assignment.scopeId,
    scopeType: scopeToDomain[assignment.scopeType],
    state: stateOf(user.deactivatedAt),
  }));

const toInvitationRow = (row: {
  email: string;
  id: string;
  name: string | null;
  role: UserRole;
}): StaffAccount => ({
  deactivatedAt: null,
  email: row.email,
  id: row.id,
  name: row.name ?? row.email,
  role: roleToDomain[row.role],
  scopeId: null,
  scopeType: null,
  state: "invited",
});

export const createPrismaIdentityRepository = (
  db: Database
): IdentityRepositoryShape => ({
  createAssignment: (input: NewRoleAssignment) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not assign the role."),
      try: () =>
        db.$transaction(async (tx) => {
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
      try: () =>
        db.userRoleAssignment.findFirst({
          orderBy: { grantedAt: "desc" },
          where: { revokedAt: null, user: { deactivatedAt: null }, userId },
        }),
    }).pipe(Effect.map((row) => (row ? toDomain(row) : null))),

  findActiveGrant: (key: GrantKey) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the role grant."),
      try: () =>
        db.userRoleAssignment.findFirst({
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
      try: () =>
        db.rolePermission.findMany({
          include: { permission: { select: { action: true, resource: true } } },
          where: { role: roleToDatabase[role] },
        }),
    }).pipe(
      Effect.map((rows) => {
        // The matrix default is the base. A stored row overrides one cell.
        // A legacy row for an unknown cell is ignored.
        const cells = new Map<string, boolean>(
          defaultGrantsFor(role).map((grant) => [grant, true])
        );
        for (const row of rows) {
          const { action, resource } = row.permission;
          if (!(isPermissionResource(resource) && isPermissionAction(action))) {
            continue;
          }
          cells.set(`${resource}:${action}`, row.allowed);
        }
        return [...cells]
          .filter(([, allowed]) => allowed)
          .map(([key]) => {
            const [resource, action] = key.split(":");
            return {
              action: action as PermissionAction,
              allowed: true,
              resource: resource as PermissionResource,
              role,
            };
          });
      })
    ),

  listGrants: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the permissions."),
      try: () =>
        db.rolePermission.findMany({
          include: { permission: { select: { action: true, resource: true } } },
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
      try: () =>
        db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(73192041)::text AS lock`;
          const wanted = input.rows.filter(
            (row) =>
              isPermissionResource(row.resource) &&
              isPermissionAction(row.action)
          );

          // A cell that matches the role default needs no stored row. The read
          // falls back to the default, so the table keeps the deviations only.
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
              return id
                ? [
                    {
                      allowed: row.allowed,
                      permissionId: id,
                      role: roleToDatabase[row.role],
                    },
                  ]
                : [];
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

          // The caller reads the full matrix back, defaults included.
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
      try: () =>
        db.$transaction(async (tx) => {
          // Serialize publication decisions so concurrent submissions cannot
          // both pass no-op and Admin lockout checks against stale state.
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
            permissions.map((row) => [`${row.resource}:${row.action}`, row.id])
          );
          const missing = changedDeviations.filter(
            (row) => !permissionId.has(`${row.resource}:${row.action}`)
          );
          if (missing.length > 0) {
            await tx.permission.createMany({
              data: missing.map(({ action, resource }) => ({
                action,
                resource,
              })),
              skipDuplicates: true,
            });
            const refreshed = await tx.permission.findMany({
              select: { action: true, id: true, resource: true },
              where: {
                OR: missing.map(({ action, resource }) => ({
                  action,
                  resource,
                })),
              },
            });
            for (const row of refreshed) {
              permissionId.set(`${row.resource}:${row.action}`, row.id);
            }
          }
          const stale = changedRows.flatMap((row) => {
            const id = permissionId.get(`${row.resource}:${row.action}`);
            const defaultAllowed =
              defaultSets
                .get(row.role)
                ?.has(grantKey(row.resource, row.action)) ?? false;
            return id && row.allowed === defaultAllowed
              ? [
                  {
                    permissionId: id,
                    role: roleToDatabase[row.role],
                  },
                ]
              : [];
          });
          if (stale.length > 0) {
            await tx.rolePermission.deleteMany({
              where: { OR: stale },
            });
          }
          const deviations = changedDeviations.flatMap((row) => {
            const id = permissionId.get(`${row.resource}:${row.action}`);
            return id
              ? [
                  {
                    allowed: row.allowed,
                    permissionId: id,
                    role: roleToDatabase[row.role],
                  },
                ]
              : [];
          });
          if (deviations.length > 0) {
            await tx.rolePermission.createMany({
              data: deviations,
              skipDuplicates: true,
            });
          }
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
      try: () =>
        db.user.findUnique({
          select: { id: true },
          where: { id: userId },
        }),
    }).pipe(Effect.map((row) => row !== null)),

  listStaff: (role) =>
    Effect.gen(function* listStaffEffect() {
      const users = yield* Effect.tryPromise({
        catch: () => databaseError("Could not read the staff accounts."),
        try: () =>
          db.user.findMany({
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
      const invitations = yield* Effect.tryPromise({
        catch: () => databaseError("Could not read the invitations."),
        try: () =>
          db.invitation.findMany({
            orderBy: { createdAt: "desc" },
            select: { email: true, id: true, name: true, role: true },
            where: {
              expiresAt: { gt: new Date() },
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
      try: () =>
        db.user.findUnique({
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

  countActiveAdmins: () =>
    Effect.tryPromise({
      catch: () => databaseError("Could not count the admins."),
      try: () =>
        db.userRoleAssignment.count({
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
      try: () => db.user.findUnique({ select: { id: true }, where: { email } }),
    }).pipe(Effect.map((row) => row !== null)),

  hasPendingInvitation: (email) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not read the invitations."),
      try: () =>
        db.invitation.findFirst({
          select: { id: true },
          where: { email, expiresAt: { gt: new Date() }, usedAt: null },
        }),
    }).pipe(Effect.map((row) => row !== null)),

  createInvitation: (input: NewInvitation) =>
    Effect.tryPromise({
      catch: () => databaseError("Could not create the invitation."),
      try: () =>
        db.$transaction(async (tx) => {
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
    Effect.tryPromise({
      catch: () => databaseError("Could not change the account."),
      try: () =>
        db.$transaction(async (tx) => {
          await tx.user.update({
            data: {
              deactivatedAt: input.active ? null : new Date(),
              state: input.active ? UserState.active : UserState.deactivated,
            },
            where: { id: input.userId },
          });
          if (!input.active) {
            await tx.session.deleteMany({ where: { userId: input.userId } });
          }
          await tx.auditEvent.create({
            data: {
              action: input.active
                ? "account.reactivated"
                : "account.deactivated",
              actorId: input.actorId,
              actorRole: input.actorRole,
              outcome: "done",
              reason: trimReason(input.reason),
              targetId: input.userId,
              targetType: "account",
            },
          });
        }),
    }),
});
