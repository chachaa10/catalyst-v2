import type { Database } from "@catalyst-v2/db";
import {
  RoleScope,
  UserRole as DatabaseUserRole,
} from "@catalyst-v2/db/generated";
import type {
  UserRole,
  UserRoleAssignment as UserRoleAssignmentRow,
} from "@catalyst-v2/db/generated";
import { Effect } from "effect";

import { databaseError } from "../../../shared/errors";
import type { Role, ScopeType } from "../../../shared/roles";
import type { IdentityRepositoryShape } from "../application/ports/identity-repository";
import type {
  PermissionGrantRow,
  PermissionAction,
  PermissionResource,
} from "../domain/permissions";
import {
  defaultGrantsFor,
  isPermissionAction,
  isPermissionResource,
} from "../domain/permissions";
import type {
  GrantKey,
  NewRoleAssignment,
  RoleAssignment,
} from "../domain/role-assignment";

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
          const wanted = input.rows.filter(
            (row) =>
              isPermissionResource(row.resource) &&
              isPermissionAction(row.action)
          );

          // One permission row for each resource and action cell.
          const existing = await tx.permission.findMany({
            select: { action: true, id: true, resource: true },
          });
          const permissionId = new Map(
            existing.map((row) => [`${row.resource}:${row.action}`, row.id])
          );

          const missing = wanted.filter(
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

          await tx.rolePermission.deleteMany({});
          const rows = wanted
            .map((row) => {
              const id = permissionId.get(`${row.resource}:${row.action}`);
              return id
                ? { allowed: row.allowed, permissionId: id, role: row.role }
                : null;
            })
            .filter(
              (
                row
              ): row is {
                allowed: boolean;
                permissionId: string;
                role: Role;
              } => row !== null
            );
          await tx.rolePermission.createMany({
            data: rows.map((row) => ({
              allowed: row.allowed,
              permissionId: row.permissionId,
              role: roleToDatabase[row.role],
            })),
            skipDuplicates: true,
          });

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

          const saved = await tx.rolePermission.findMany({
            include: {
              permission: { select: { action: true, resource: true } },
            },
          });
          return saved
            .map(toGrantRow)
            .filter(
              (row) =>
                isPermissionResource(row.resource) &&
                isPermissionAction(row.action)
            );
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
});
