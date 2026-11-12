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
