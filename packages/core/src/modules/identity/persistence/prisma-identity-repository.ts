import { randomUUID } from "node:crypto";

import {
  expiredGraduation,
  graduationCutoff,
} from "@catalyst-v2/auth/graduate-access";
import { parseFullName } from "@catalyst-v2/db";
import { UserRole as DatabaseUserRole } from "@catalyst-v2/db/generated";
import type { Prisma, UserRole } from "@catalyst-v2/db/generated";
import { trimReason } from "@core/modules/audit/audit.public";
import type { AuditInput } from "@core/modules/audit/audit.public";
import {
  identityDatabaseError,
  identityNotFoundError,
  identityValidationError,
  isIdentityError,
} from "@core/modules/identity/application/identity-errors";
import type { IdentityDatabaseReason } from "@core/modules/identity/application/identity-errors";
import type {
  AuditEvents,
  IdentityRepository,
} from "@core/modules/identity/application/ports/identity-repository";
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
import type { RoleAssignment } from "@core/modules/identity/domain/role-assignment";
import type {
  StaffAccount,
  StaffInvitation,
} from "@core/modules/identity/domain/staff";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { Role, ScopeType } from "@core/shared/roles";
import { roles } from "@core/shared/roles";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, pipe, Result } from "effect";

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
import {
  accountProfileRowSchema,
  activationUserRowSchema,
  deploymentAdminRecordRowSchema,
  deploymentAdminRowSchema,
  recoveryAdminRowSchema,
  recoveryChallengeRowSchema,
  recoveryTargetRowSchema,
  recoveryUserRowSchema,
} from "./workflow-row-schemas";

const roleToDomain: Record<UserRole, Role> = {
  admin: "admin",
  adviser: "adviser",
  auditor: "auditor",
  company_representative: "company_representative",
  student: "student",
};

const roleToDatabase: Record<Role, UserRole> = {
  admin: DatabaseUserRole.admin,
  adviser: DatabaseUserRole.adviser,
  auditor: DatabaseUserRole.auditor,
  company_representative: DatabaseUserRole.company_representative,
  student: DatabaseUserRole.student,
};

const staffRoleValues: UserRole[] = [
  DatabaseUserRole.admin,
  DatabaseUserRole.adviser,
  DatabaseUserRole.auditor,
];

const asIdentityError = (cause: unknown, reason: IdentityDatabaseReason) =>
  isIdentityError(cause) ? cause : identityDatabaseError(reason, cause);

const decode = <A>(
  reason: IdentityDatabaseReason,
  result: Result.Result<A, RowDecodeError>
) => liftRowResult(result, (cause) => asIdentityError(cause, reason));

const dbResultCall = <A>(
  reason: IdentityDatabaseReason,
  run: () => Promise<Result.Result<A, RowDecodeError>>
) =>
  Effect.gen(function* dbResultCallEffect() {
    const result = yield* Effect.tryPromise({
      catch: (cause) => asIdentityError(cause, reason),
      try: run,
    });

    return yield* decode(reason, result);
  });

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

const findUser: (
  db: DatabaseClient,
  userId: string
) => Promise<Result.Result<IdentityUser | null, RowDecodeError>> = async (
  db,
  userId
) => {
  const row = await db.user.findFirst({
    select: userSelect,
    where: userWhere(userId),
  });

  if (row === null) {
    return Result.succeed(null);
  }

  return decodeRowResult(identityUserSchema, row);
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

const companyScope: (
  db: ScopeDb,
  user: IdentityUser
) => Promise<Result.Result<UserScope, RowDecodeError>> = async (db, user) => {
  const company = await db.company.findFirst({
    select: { slug: true },
    where: { archivedAt: null, employerUserId: user.id },
  });

  if (company === null) {
    return Result.succeed({
      scopeId: null,
      scopeType: "company",
    } satisfies UserScope);
  }

  return Result.map(
    decodeRowResult(companyScopeRowSchema, company),
    (row) =>
      ({
        scopeId: row.slug,
        scopeType: "company",
      }) satisfies UserScope
  );
};

const programScope: (
  db: ScopeDb,
  user: IdentityUser
) => Promise<Result.Result<UserScope, RowDecodeError>> = async (db, user) => {
  const enrollment = await db.enrollment.findFirst({
    orderBy: { enrolledAt: "desc" },
    select: { program: { select: { slug: true } } },
    where: { status: "enrolled", studentId: user.id },
  });

  if (enrollment === null) {
    return Result.succeed({
      scopeId: null,
      scopeType: "program",
    } satisfies UserScope);
  }

  return Result.map(
    decodeRowResult(programScopeRowSchema, enrollment),
    (row) =>
      ({
        scopeId: row.program.slug,
        scopeType: "program",
      }) satisfies UserScope
  );
};

interface UserScope {
  scopeId: string | null;
  scopeType: ScopeType;
}

const scopeFor: (
  db: ScopeDb,
  user: IdentityUser
) => Promise<Result.Result<UserScope, RowDecodeError>> = async (db, user) => {
  const role = roleToDomain[user.role];

  if (role === "admin") {
    return Result.succeed({
      scopeId: null,
      scopeType: "global",
    } satisfies UserScope);
  }

  if (role === "company_representative") {
    return await companyScope(db, user);
  }

  if (role === "student") {
    return await programScope(db, user);
  }

  return Result.succeed({
    scopeId: user.institution?.slug ?? null,
    scopeType: "institution",
  } satisfies UserScope);
};

const toAssignment: (
  db: ScopeDb,
  user: IdentityUser
) => Promise<Result.Result<RoleAssignment, RowDecodeError>> = async (
  db,
  user
) => {
  const scope = await scopeFor(db, user);

  return pipe(
    scope,
    Result.map(
      (value) =>
        ({
          grantedAt: user.createdAt,
          grantedBy: String(user.id),
          id: user.slug,
          revokedAt: null,
          role: roleToDomain[user.role],
          scopeId: value.scopeId,
          scopeType: value.scopeType,
          userId: String(user.id),
        }) satisfies RoleAssignment
    )
  );
};

const staffScope: (user: IdentityUser) => UserScope = (user) => {
  const role = roleToDomain[user.role];

  if (role === "admin") {
    return { scopeId: null, scopeType: "global" };
  }

  if (role === "company_representative") {
    return { scopeId: null, scopeType: "company" };
  }

  return {
    scopeId: user.institution?.slug ?? null,
    scopeType: "institution",
  };
};

const toStaffAccount = (userInput: IdentityUser) =>
  Result.map(decodeRowResult(identityUserSchema, userInput), (user) => {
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
    } satisfies StaffAccount;
  });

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
  const storedRows = await client.permissionGrant.findMany();

  const decoded = Result.all(
    storedRows.map((row) => decodeRowResult(permissionGrantRowSchema, row))
  );

  return pipe(
    decoded,
    Result.map((stored) =>
      mergeGrantRows(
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
      )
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

  return [
    {
      action: input.action,
      actorId: input.actorId,
      actorRole: input.actorRole,
      metadata: { count: rows.length },
      outcome: "done",
      targetId: null,
      targetType: "permission",
    },
  ] satisfies AuditInput[];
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
  ) => Effect.Effect<infer O, infer E>
    ? (...args: A) => Effect.Effect<O, E>
    : IdentityRepository["Service"][K] extends Effect.Effect<infer O, infer E>
      ? Effect.Effect<O, E>
      : never;
};

interface GrantPublicationResult {
  auditEvents: readonly AuditInput[];
  rows: PermissionGrantRow[];
  status: "changed" | "unchanged" | "lockout";
}

const assignRoleInRepository = async (
  db: DatabaseClient,
  input: Parameters<IdentityRepository["Service"]["createAssignment"]>[0]
) => {
  const userRow = await db.user.findFirst({
    select: userSelect,
    where: userWhere(input.userId),
  });

  if (userRow === null) {
    throw identityNotFoundError("user_not_found");
  }

  const userResult = decodeRowResult(identityUserSchema, userRow);

  if (Result.isFailure(userResult)) {
    return Result.fail(userResult.failure);
  }

  const user = userResult.success;

  const updatedResult = decodeRowResult(
    identityUserSchema,
    await db.user.update({
      data: { role: roleToDatabase[input.role] },
      select: userSelect,
      where: { id: user.id },
    })
  );

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  if (input.role === "adviser" || input.role === "auditor") {
    await db.staffProfile.upsert({
      create: {
        slug: randomUUID(),
        userId: user.id,
      },
      update: {},
      where: { userId: user.id },
    });
  }

  const auditEvents: AuditInput[] = [
    {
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
    },
  ];

  const assignment = await toAssignment(db, updated);

  if (Result.isFailure(assignment)) {
    return Result.fail(assignment.failure);
  }

  return Result.succeed({ assignment: assignment.success, auditEvents });
};

const createIdentityRepositoryFor = (db: DatabaseClient) =>
  ({
    createAssignment: (input) =>
      dbResultCall(
        "could_not_assign_the_role",
        async () => await assignRoleInRepository(db, input)
      ),

    graduateAccess: (userId, now) =>
      dbResultCall<"limited" | "expired" | "regular">(
        "could_not_read_the_account",
        async () => {
          const row = await db.enrollment.findFirst({
            where: { student: userWhere(userId), status: "graduated" },
            orderBy: { graduationDate: "asc" },
            select: { graduationDate: true },
          });

          if (!row) {
            return Result.succeed("regular");
          }

          return Result.succeed(
            row.graduationDate !== null &&
              row.graduationDate <= graduationCutoff(now)
              ? "expired"
              : "limited"
          );
        }
      ),
    deactivateGraduates: (now) =>
      dbResultCall("could_not_change_the_account", async () => {
        const where: Prisma.UserWhereInput = {
          role: "student",
          status: { in: ["active", "pending_activation"] },
          enrollments: { some: expiredGraduation(now) },
        };

        const batch = await db.user.findMany({
          where,
          orderBy: { id: "asc" },
          take: 100,
          select: { id: true },
        });

        const users = await db.user.updateManyAndReturn({
          where: { ...where, id: { in: batch.map((row) => row.id) } },
          data: { status: "deactivated" },
          select: { id: true, slug: true, status: true },
        });

        if (users.length > 0) {
          await db.session.deleteMany({
            where: { userId: { in: users.map((user) => user.id) } },
          });
          await db.auditLog.createMany({
            data: users.map((user) => ({
              action: "student.graduate_deactivated",
              entityType: "user",
              entityId: user.id,
              entitySlug: user.slug,
              reason: "Six calendar months after official graduation",
              newValues: { status: user.status },
            })),
          });
        }

        return Result.succeed(users.length);
      }),
    findActiveByUser: (userId) =>
      dbResultCall("could_not_read_the_role_assignment", async () => {
        const userResult = await findUser(db, userId);

        if (Result.isFailure(userResult)) {
          return Result.fail(userResult.failure);
        }

        const user = userResult.success;

        if (user === null || !isActiveUser(user)) {
          return Result.succeed(null);
        }

        return await toAssignment(db, user);
      }),

    findActiveGrant: (key) =>
      dbResultCall("could_not_read_the_role_grant", async () => {
        const userResult = await findUser(db, key.userId);

        if (Result.isFailure(userResult)) {
          return Result.fail(userResult.failure);
        }

        const user = userResult.success;

        if (user === null || !isActiveUser(user)) {
          return Result.succeed(null);
        }

        if (roleToDomain[user.role] !== key.role) {
          return Result.succeed(null);
        }

        const assignment = await toAssignment(db, user);

        return pipe(
          assignment,
          Result.map((value) =>
            value.scopeType === key.scopeType && value.scopeId === key.scopeId
              ? value
              : null
          )
        );
      }),

    grantsForRole: (role) =>
      dbResultCall("could_not_read_the_permissions", async () => {
        const rows = await loadGrantRows(db);

        return pipe(
          rows,
          Result.map((value) =>
            value.filter((row) => row.role === role && row.allowed)
          )
        );
      }),

    listGrants: dbResultCall(
      "could_not_read_the_permissions",
      async () => await loadGrantRows(db)
    ),

    saveGrants: (input) =>
      dbResultCall("could_not_save_the_permissions", async () => {
        const rowsResult = await loadGrantRows(db);

        if (Result.isFailure(rowsResult)) {
          return Result.fail(rowsResult.failure);
        }

        const rows = mergeGrantRows(rowsResult.success, input.rows);

        const auditEvents = await writeGrantRows(db, {
          action: "identity.permission.save",
          actorId: input.actorId,
          actorRole: input.actorRole,
          rows: input.rows,
        });

        return Result.succeed({ auditEvents, rows });
      }),

    publishGrants: (input) =>
      dbResultCall<GrantPublicationResult>(
        "could_not_publish_the_permissions",
        async () => {
          const effectiveResult = await loadGrantRows(db);

          if (Result.isFailure(effectiveResult)) {
            return Result.fail(effectiveResult.failure);
          }

          const effective = effectiveResult.success;
          const candidate = mergeGrantRows(effective, input.rows);

          if (blocksAdminLockout(candidate)) {
            return Result.succeed({
              auditEvents: [],
              rows: effective,
              status: "lockout",
            } satisfies GrantPublicationResult);
          }

          if (!grantsChanged(effective, input.rows)) {
            return Result.succeed({
              auditEvents: [],
              rows: effective,
              status: "unchanged",
            } satisfies GrantPublicationResult);
          }

          const auditEvents = await writeGrantRows(db, {
            action: "identity.permission.publish",
            actorId: input.actorId,
            actorRole: input.actorRole,
            rows: input.rows,
          });

          return Result.succeed({
            auditEvents,
            rows: candidate,
            status: "changed",
          } satisfies GrantPublicationResult);
        }
      ),

    userExists: (userId) =>
      dbResultCall("could_not_read_the_user", async () => {
        const user = await findUser(db, userId);

        return pipe(
          user,
          Result.map((value) => value !== null)
        );
      }),

    listStaff: (role) =>
      dbResultCall("could_not_read_the_staff_accounts", async () => {
        const users = await db.user.findMany({
          orderBy: { name: "asc" },
          select: userSelect,
          where: {
            role:
              role === null ? { in: staffRoleValues } : roleToDatabase[role],
          },
        });

        return Result.all(users.map(toStaffAccount));
      }),

    getStaffAccount: (userId) =>
      dbResultCall("could_not_read_the_account", async () => {
        const userResult = await findUser(db, userId);

        if (Result.isFailure(userResult)) {
          return Result.fail(userResult.failure);
        }

        const user = userResult.success;

        return Result.succeed(
          user === null
            ? null
            : {
                deactivatedAt: deactivatedAtOf(user),
                email: user.email,
                id: String(user.id),
                name: user.name,
                roles: [roleToDomain[user.role]],
                state: stateOf(user),
              }
        );
      }),

    countActiveAdmins: Effect.tryPromise({
      catch: () => identityDatabaseError("could_not_count_the_admins"),
      try: async () =>
        await db.user.count({
          where: { role: DatabaseUserRole.admin, status: "active" },
        }),
    }),

    countActiveAuditors: Effect.tryPromise({
      catch: () => identityDatabaseError("could_not_change_the_account"),
      try: async () =>
        await db.user.count({
          where: {
            archivedAt: null,
            banned: false,
            role: DatabaseUserRole.auditor,
            status: "active",
          },
        }),
    }),

    notifyAuditorDeactivation: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const admins = await db.user.findMany({
          select: { id: true },
          where: {
            archivedAt: null,
            banned: false,
            role: DatabaseUserRole.admin,
            status: "active",
          },
        });

        if (admins.length === 0) {
          return Result.succeed(undefined);
        }

        const releasedText = `${input.released} unfinished verification ${input.released === 1 ? "request" : "requests"} returned to the shared queue.`;
        const revisionText = `${input.waitingRevisions} applicant ${input.waitingRevisions === 1 ? "revision remains" : "revisions remain"} waiting until resubmission.`;

        await db.notification.createMany({
          data: admins.map((admin) => ({
            body: `${input.name} was deactivated. ${releasedText} ${revisionText} Reason: ${input.reason}`,
            notificationType: "company_verification" as const,
            recipientId: admin.id,
            slug: randomUUID(),
            subjectId: BigInt(input.auditorId),
            subjectSlug: null,
            subjectType: "staff_account",
            title: "Company Auditor deactivated",
          })),
        });

        return Result.succeed(undefined);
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

    createInvitation: (input) =>
      dbResultCall("could_not_create_the_invitation", async () => {
        const parsed = parseFullName(input.name);
        const givenName = parsed?.givenName ?? input.name;
        const surname = parsed?.surname ?? input.name;

        const decoded = decodeRowResult(
          invitedUserRowSchema,
          await db.user.create({
            data: {
              email: input.email,
              givenName,
              middleName: parsed?.middleName ?? null,
              mustChangePassword: false,
              name: input.name,
              role: roleToDatabase[input.role],
              slug: randomUUID(),
              status: "pending_activation",
              surname,
            },
            select: { email: true, id: true, name: true, role: true },
          })
        );

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const user = decoded.success;
        await db.job.create({
          data: {
            jobType: "email_notification",
            subjectType: "activation",
            subjectId: user.id,
            idempotencyKey: `activation:${String(user.id)}`,
            nextAttemptAt: input.releaseAt,
          },
        });

        if (input.role === "adviser" || input.role === "auditor") {
          await db.staffProfile.create({
            data: { slug: randomUUID(), userId: user.id },
          });
        }

        return Result.succeed({
          auditEvents: [
            {
              action: "identity.staff.invite",
              actorId: input.invitedBy,
              actorRole: "admin",
              metadata: { role: input.role },
              outcome: "done",
              targetId: String(user.id),
              targetType: "user",
            },
          ] satisfies AuditInput[],
          invitation: {
            email: user.email,

            id: String(user.id),
            name: user.name ?? user.email,
            role: roleToDomain[user.role],
          } satisfies StaffInvitation,
        });
      }),

    setAccountActive: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const userRow = await db.user.findFirst({
          select: { id: true },
          where: userWhere(input.userId),
        });

        if (userRow === null) {
          throw identityNotFoundError("user_not_found");
        }

        const decoded = decodeRowResult(idRowSchema, userRow);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const user = decoded.success;

        await db.user.update({
          data: input.active
            ? {
                banned: false,
                status: "active",
              }
            : {
                banned: true,
                invitationTokenExpiresAt: null,
                invitationTokenHash: null,
                status: "deactivated",
              },
          where: { id: user.id },
        });

        if (!input.active) {
          await db.session.deleteMany({
            where: {
              OR: [{ userId: user.id }, { impersonatedById: user.id }],
            },
          });
          await db.verification.deleteMany({
            where: { value: String(user.id) },
          });
          await db.job.deleteMany({
            where: {
              status: { in: ["pending", "retry"] },
              subjectId: user.id,
              subjectType: { in: ["activation", "assisted_recovery"] },
            },
          });
        }

        return Result.succeed({ auditEvents: [accountAuditData(input)] });
      }),

    getAccountSecurity: (input) =>
      dbResultCall("could_not_read_the_account_security", async () => {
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
          return Result.succeed(null);
        }

        const userResult = decodeRowResult(accountSecurityRowSchema, userRow);

        if (Result.isFailure(userResult)) {
          return Result.fail(userResult.failure);
        }

        const user = userResult.success;

        const sessionRows = await db.session.findMany({
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: sessionSelect,
          where: { expiresAt: { gt: input.now }, userId: user.id },
        });

        const sessionsResult = Result.all(
          sessionRows.map((row) =>
            decodeRowResult(sessionSecurityRowSchema, row)
          )
        );

        return pipe(
          sessionsResult,
          Result.map((sessions) => ({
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
          }))
        );
      }),

    revokeAccountSession: (input) =>
      dbResultCall("could_not_sign_out_the_session", async () => {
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

        const decoded = decodeRowResult(sessionTargetRowSchema, targetRow);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const target = decoded.success;

        if (target.token === input.currentSessionToken) {
          throw identityValidationError(
            "use_sign_out_to_end_the_current_session_this_session_cannot_be_signed_out_here"
          );
        }

        await db.session.delete({ where: { id: target.id } });

        return Result.succeed({
          auditEvents: [
            {
              action: "account.session_revoke",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { sessionId: String(target.id) },
              outcome: "done",
              targetId: input.actorId,
              targetType: "user",
            },
          ] satisfies AuditInput[],
          revocation: {
            id: String(target.id),
            ipAddress: target.ipAddress,
            userAgent: target.userAgent,
          },
        });
      }),

    revokeOtherAccountSessions: (input) =>
      Effect.tryPromise({
        catch: (cause) =>
          asIdentityError(cause, "could_not_sign_out_the_other_sessions"),
        try: async () => {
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

          return {
            auditEvents: [
              {
                action: "account.sessions_revoke",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: { revoked: deleted.count },
                outcome: "done",
                targetId: input.actorId,
                targetType: "user",
              },
            ] satisfies AuditInput[],
            revocation: { revoked: deleted.count },
          };
        },
      }),

    findAdminsForDeployment: Effect.tryPromise({
      catch: (cause) => asIdentityError(cause, "could_not_read_the_account"),
      try: async () => {
        const rows = await db.user.findMany({
          select: {
            email: true,
            id: true,
            institutionId: true,
            slug: true,
            status: true,
          },
          take: 2,
          where: {
            role: DatabaseUserRole.admin,
            status: { in: ["active", "pending_activation"] },
          },
        });

        const decoded = Result.all(
          rows.map((row) =>
            decodeRowResult(deploymentAdminRecordRowSchema, row)
          )
        );

        if (Result.isFailure(decoded)) {
          throw identityDatabaseError(
            "could_not_read_the_account",
            decoded.failure
          );
        }

        return decoded.success;
      },
    }),

    deactivateAdminForDeployment: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        await db.user.update({
          data: {
            banReason: input.reason,
            banned: true,
            status: "deactivated",
          },
          where: { id: input.adminId },
        });
        await db.session.deleteMany({
          where: {
            OR: [
              { impersonatedById: input.adminId },
              { userId: input.adminId },
            ],
          },
        });

        return Result.succeed(undefined);
      }),

    createDeploymentAdmin: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const successorResult = decodeRowResult(
          deploymentAdminRowSchema,
          await db.user.create({
            data: {
              email: input.email,
              emailVerified: true,
              givenName: input.givenName,
              institutionId: input.institutionId,
              name: input.name,
              role: DatabaseUserRole.admin,
              slug: input.slug,
              status: "active",
              surname: input.surname,
            },
            select: { email: true, id: true, slug: true },
          })
        );

        if (Result.isFailure(successorResult)) {
          return Result.fail(successorResult.failure);
        }

        const successor = successorResult.success;

        await db.account.create({
          data: {
            accountId: String(successor.id),
            password: input.passwordHash,
            providerId: "credential",
            userId: successor.id,
          },
        });

        return Result.succeed(successor);
      }),

    recordDeploymentAudit: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        await db.auditLog.create({
          data: {
            action: input.action,
            entityId: input.entityId,
            entityType: "user",
            newValues: { admin: input.newAdminSlug },
            previousValues: { admin: input.previousAdminSlug },
            reason: input.reason,
          },
        });

        return Result.succeed(undefined);
      }),

    getAccountProfile: (userId) =>
      dbResultCall("could_not_read_the_account", async () => {
        const row = await db.user.findFirst({
          select: { email: true, id: true, name: true },
          where: userWhere(userId),
        });

        return row === null
          ? Result.succeed(null)
          : decodeRowResult(accountProfileRowSchema, row);
      }),

    updateDisplayName: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const row = await db.user.findFirst({
          select: { id: true },
          where: userWhere(input.userId),
        });

        if (row === null) {
          throw identityNotFoundError("user_not_found");
        }

        const decoded = decodeRowResult(idRowSchema, row);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        await db.user.update({
          data: { name: input.name },
          where: { id: decoded.success.id },
        });

        return Result.succeed({
          auditEvents: [
            {
              action: "account.profile.update",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { field: "displayName" },
              outcome: "done",
              reason: null,
              targetId: input.userId,
              targetType: "account",
            },
          ] satisfies AuditInput[],
        } satisfies AuditEvents);
      }),

    findInvitationActivation: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const row = await db.user.findFirst({
          select: { id: true, role: true },
          where: invitationActivationWhere(input),
        });

        if (row === null) {
          return Result.succeed(null);
        }

        return Result.map(
          decodeRowResult(activationUserRowSchema, row),
          (user) => ({
            id: user.id,
            role: roleToDomain[user.role],
          })
        );
      }),

    consumeInvitationActivation: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const updated = await db.user.updateMany({
          data: {
            emailVerified: true,
            invitationTokenExpiresAt: null,
            invitationTokenHash: null,
            mustChangePassword: false,
            status: "active",
          },
          where: { ...invitationActivationWhere(input), id: input.id },
        });

        if (updated.count === 0) {
          return Result.succeed(false);
        }

        await db.account.create({
          data: {
            accountId: String(input.id),
            password: input.passwordHash,
            providerId: "credential",
            userId: input.id,
          },
        });

        return Result.succeed(true);
      }),

    findRecoveryAdmin: (userId) =>
      dbResultCall("could_not_read_the_account", async () => {
        const id = toBigIntId(userId);

        if (id === null) {
          return Result.succeed(null);
        }

        const row = await db.user.findFirst({
          select: { institutionId: true },
          where: {
            archivedAt: null,
            banned: false,
            id,
            role: "admin",
            status: "active",
          },
        });

        return row === null
          ? Result.succeed(null)
          : decodeRowResult(recoveryAdminRowSchema, row);
      }),

    findRecoveryTarget: (input) =>
      dbResultCall("could_not_read_the_account", async () => {
        const row = await db.user.findFirst({
          select: { email: true, id: true },
          where: {
            ...recoveryEligibleWhere,
            AND:
              input.institutionId === null
                ? []
                : [{ institutionId: input.institutionId }],
            accounts: { some: { providerId: "credential" } },
            email: input.email,
          },
        });

        return row === null
          ? Result.succeed(null)
          : decodeRowResult(recoveryTargetRowSchema, row);
      }),

    storeRecoveryChallenge: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const value = String(input.userId);

        await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('assisted-recovery'),hashtext(${value}))`;
        await db.verification.deleteMany({
          where: {
            identifier: { startsWith: input.previousIdentifierPrefix },
            value,
          },
        });
        await db.verification.create({
          data: {
            createdAt: input.createdAt,
            expiresAt: input.expiresAt,
            identifier: input.identifier,
            value,
          },
        });

        return Result.succeed(undefined);
      }),

    enqueueRecoveryEmail: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        await db.job.create({
          data: {
            jobType: "email_notification",
            payload: {
              category: "recovery",
              link: input.link,
              recipientEmail: input.email,
              subject: input.subject,
              temporaryPassword: input.temporaryPassword,
              text: input.text,
            },
            subjectId: input.userId,
            subjectType: "assisted_recovery",
          },
        });

        return Result.succeed(undefined);
      }),

    findRecoveryChallenge: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const row = await db.verification.findFirst({
          select: { createdAt: true, id: true, value: true },
          where: {
            expiresAt: { gt: input.now },
            identifier: input.identifier,
          },
        });

        return row === null
          ? Result.succeed(null)
          : decodeRowResult(recoveryChallengeRowSchema, row);
      }),

    replaceRecoveryCredential: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const targetRow = await db.user.findFirst({
          select: { id: true, role: true },
          where: { ...recoveryEligibleWhere, id: input.userId },
        });

        const consumed = await db.verification.deleteMany({
          where: {
            expiresAt: { gt: input.now },
            id: input.challengeId,
            identifier: input.identifier,
          },
        });

        if (targetRow === null || consumed.count === 0) {
          return Result.succeed(null);
        }

        const targetResult = decodeRowResult(recoveryUserRowSchema, targetRow);

        if (Result.isFailure(targetResult)) {
          return Result.fail(targetResult.failure);
        }

        const target = targetResult.success;

        const changed = await db.account.updateMany({
          data: { password: input.passwordHash },
          where: {
            providerId: "credential",
            updatedAt: { lte: input.createdAt },
            userId: target.id,
          },
        });

        if (changed.count === 0) {
          return Result.succeed(null);
        }

        await db.session.deleteMany({
          where: {
            OR: [{ userId: target.id }, { impersonatedById: target.id }],
          },
        });
        await db.verification.deleteMany({
          where: {
            identifier: { startsWith: input.resetPasswordPrefix },
            value: String(target.id),
          },
        });
        await db.user.update({
          data: { mustChangePassword: false },
          where: { id: target.id },
        });

        return Result.succeed({
          id: target.id,
          role: roleToDomain[target.role],
        });
      }),

    storeMfaEnrollmentSetup: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        await db.verification.create({
          data: {
            expiresAt: input.expiresAt,
            identifier: input.identifier,
            value: input.value,
          },
        });

        return Result.succeed(undefined);
      }),

    readMfaEnrollmentSetup: (input) =>
      dbResultCall("could_not_read_the_account", async () => {
        const row = await db.verification.findFirst({
          orderBy: { id: "desc" },
          select: { expiresAt: true, value: true },
          where: { identifier: input.identifier },
        });

        if (row === null || row.expiresAt.getTime() <= input.now.getTime()) {
          return Result.succeed(null);
        }

        return Result.succeed(row.value);
      }),

    deleteMfaEnrollmentSetup: (identifier) =>
      dbResultCall("could_not_change_the_account", async () => {
        await db.verification.deleteMany({ where: { identifier } });

        return Result.succeed(undefined);
      }),
  }) satisfies DirectIdentityRepository;

const invitationActivationWhere = (input: {
  invitationTokenHash: string;
  now: Date;
}) => ({
  archivedAt: null,
  banned: false,
  invitationTokenExpiresAt: { gt: input.now },
  invitationTokenHash: input.invitationTokenHash,
  role: { in: ["student" as const, "adviser" as const, "auditor" as const] },
  status: "pending_activation" as const,
});

const recoveryEligibleWhere = {
  archivedAt: null,
  banned: false,
  emailVerified: true,
  role: {
    in: [
      "student" as const,
      "adviser" as const,
      "auditor" as const,
      "company_representative" as const,
    ],
  },
  status: "active" as const,
};

const runOnRepository = <A, E>(
  use: (repository: IdentityRepository["Service"]) => Effect.Effect<A, E>
) => withActiveDatabase((db) => use(createIdentityRepositoryFor(db)));

const createActiveIdentityRepository = () => {
  const repository: IdentityRepository["Service"] = {
    createAssignment: (input) =>
      runOnRepository((repo) => repo.createAssignment(input)),
    graduateAccess: (id, now) =>
      runOnRepository((repo) => repo.graduateAccess(id, now)),
    deactivateGraduates: (now) =>
      runOnRepository((repo) => repo.deactivateGraduates(now)),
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
    countActiveAuditors: runOnRepository((repo) => repo.countActiveAuditors),
    notifyAuditorDeactivation: (input) =>
      runOnRepository((repo) => repo.notifyAuditorDeactivation(input)),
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
    findAdminsForDeployment: runOnRepository(
      (repo) => repo.findAdminsForDeployment
    ),
    deactivateAdminForDeployment: (input) =>
      runOnRepository((repo) => repo.deactivateAdminForDeployment(input)),
    createDeploymentAdmin: (input) =>
      runOnRepository((repo) => repo.createDeploymentAdmin(input)),
    recordDeploymentAudit: (input) =>
      runOnRepository((repo) => repo.recordDeploymentAudit(input)),
    getAccountProfile: (userId) =>
      runOnRepository((repo) => repo.getAccountProfile(userId)),
    updateDisplayName: (input) =>
      runOnRepository((repo) => repo.updateDisplayName(input)),
    findInvitationActivation: (input) =>
      runOnRepository((repo) => repo.findInvitationActivation(input)),
    consumeInvitationActivation: (input) =>
      runOnRepository((repo) => repo.consumeInvitationActivation(input)),
    findRecoveryAdmin: (userId) =>
      runOnRepository((repo) => repo.findRecoveryAdmin(userId)),
    findRecoveryTarget: (input) =>
      runOnRepository((repo) => repo.findRecoveryTarget(input)),
    storeRecoveryChallenge: (input) =>
      runOnRepository((repo) => repo.storeRecoveryChallenge(input)),
    enqueueRecoveryEmail: (input) =>
      runOnRepository((repo) => repo.enqueueRecoveryEmail(input)),
    findRecoveryChallenge: (input) =>
      runOnRepository((repo) => repo.findRecoveryChallenge(input)),
    replaceRecoveryCredential: (input) =>
      runOnRepository((repo) => repo.replaceRecoveryCredential(input)),
    storeMfaEnrollmentSetup: (input) =>
      runOnRepository((repo) => repo.storeMfaEnrollmentSetup(input)),
    readMfaEnrollmentSetup: (input) =>
      runOnRepository((repo) => repo.readMfaEnrollmentSetup(input)),
    deleteMfaEnrollmentSetup: (identifier) =>
      runOnRepository((repo) => repo.deleteMfaEnrollmentSetup(identifier)),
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
