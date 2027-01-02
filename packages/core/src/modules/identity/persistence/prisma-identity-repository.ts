import { randomUUID } from "node:crypto";

import {
  expiredGraduation,
  graduationCutoff,
} from "@catalyst-v2/auth/graduate-access";
import type { Database, Condition, ModelAccessor } from "@catalyst-v2/db";
import { and, or, parseFullName } from "@catalyst-v2/db";
import { UserRole as DatabaseUserRole } from "@catalyst-v2/db/enums";
import type { UserRole } from "@catalyst-v2/db/enums";
import type { Contract } from "@catalyst-v2/db/generated8";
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
import type { RoleAssignment } from "@core/modules/identity/domain/role-assignment";
import { staffRoles } from "@core/modules/identity/domain/staff";
import type {
  StaffAccount,
  StaffInvitation,
} from "@core/modules/identity/domain/staff";
import { isNumericId, toBigIntId } from "@core/shared/keys";
import { pageResultOf, pageWindowOf } from "@core/shared/page";
import { decodeRowResult, liftRowResult } from "@core/shared/persistence-row";
import type { RowDecodeError } from "@core/shared/persistence-row";
import type { Role, ScopeType } from "@core/shared/roles";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect, pipe, Result } from "effect";

import {
  accountSecurityRowSchema,
  companyScopeRowSchema,
  idRowSchema,
  identityUserSchema,
  invitedUserRowSchema,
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

const sessionSelect = (q: Database["orm"]["public"]["Session"]) =>
  q.select("createdAt", "expiresAt", "id", "ipAddress", "token", "userAgent");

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

const userSelect = (q: Database["orm"]["public"]["User"]) =>
  q
    .select(
      "banned",
      "createdAt",
      "email",
      "id",
      "institutionId",
      "name",
      "role",
      "slug",
      "status",
      "updatedAt"
    )
    .include("institution", (institution) => institution.select("slug"));

type UserPredicate = (
  x: ModelAccessor<Contract, "User", "public">
) => Condition<Contract>;

const userWhere = (userId: string) =>
  (isNumericId(userId)
    ? (x) => x.id.eq(toBigIntId(userId) ?? -1n)
    : (x) => x.slug.eq(userId)) satisfies UserPredicate;

const findUser: (
  db: DatabaseClient,
  userId: string
) => Promise<Result.Result<IdentityUser | null, RowDecodeError>> = async (
  db,
  userId
) => {
  const row = await db.orm.public.User.where(userWhere(userId))
    .with(userSelect)
    .first();

  if (row === null) {
    return Result.succeed(null);
  }

  return decodeRowResult(identityUserSchema, row);
};

const escapeLikeValue = (value: string) =>
  value.replaceAll(/[\\%_]/gu, (character) => `\\${character}`);

const searchPatternOf = (search: string) =>
  `%${escapeLikeValue(search.trim())}%`;

const staffListWhere =
  (search: string) => (x: ModelAccessor<Contract, "User", "public">) => {
    const query = search.trim().toLowerCase();
    const base = x.role.in(staffRoleValues);

    if (query.length === 0) {
      return base;
    }

    const pattern = searchPatternOf(query);
    const roleMatches = staffRoles
      .filter((role) => role.includes(query))
      .map((role) => x.role.eq(roleToDatabase[role]));
    const stateMatches = [
      ...("active".includes(query) ? [x.status.eq("active")] : []),
      ...("deactivated".includes(query)
        ? [x.status.in(["deactivated", "archived"])]
        : []),
      ...("invited".includes(query) ? [x.status.eq("pending_activation")] : []),
    ];

    return and(
      base,
      or(
        x.name.ilike(pattern),
        x.email.ilike(pattern),
        ...roleMatches,
        ...stateMatches
      )
    );
  };

const staffExceptionWhere = (x: ModelAccessor<Contract, "User", "public">) =>
  and(
    x.role.in([roleToDatabase.adviser, roleToDatabase.auditor]),
    x.status.in(["deactivated", "archived"])
  );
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

type ScopeDb = DatabaseClient;

const companyScope: (
  db: ScopeDb,
  user: IdentityUser
) => Promise<Result.Result<UserScope, RowDecodeError>> = async (db, user) => {
  const company = await db.orm.public.Company.where((x) =>
    and(x.archivedAt.eq(null), x.employerUserId.eq(user.id))
  )
    .select("slug")
    .first();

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
  const enrollment = await db.orm.public.Enrollment.where((x) =>
    and(x.status.eq("enrolled"), x.studentId.eq(user.id))
  )
    .include("program", (r) => r.select("slug"))
    .orderBy([(x) => x.enrolledAt.desc()])
    .first();

  if (enrollment === null) {
    return Result.succeed({
      scopeId: null,
      scopeType: "program",
    } satisfies UserScope);
  }

  return Result.map(
    decodeRowResult(programScopeRowSchema, {
      program: { slug: enrollment.program?.slug ?? "" },
    }),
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

const accountAuditData = (
  input: Parameters<IdentityRepository["Service"]["setAccountActive"]>[0]
) => ({
  action: input.active ? "account.reactivated" : "account.deactivated",
  actorId: input.actorId,
  actorRole: input.actorRole,
  outcome: input.active ? ("done" as const) : ("done" as const),
  reason: trimReason(input.reason),
  targetId: input.userId,
  targetType: "account",
});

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

const assignRoleInRepository = async (
  db: DatabaseClient,
  input: Parameters<IdentityRepository["Service"]["createAssignment"]>[0]
) => {
  const userRow = await db.orm.public.User.where(userWhere(input.userId))
    .with(userSelect)
    .first();

  if (userRow === null) {
    throw identityNotFoundError("user_not_found");
  }

  const userResult = decodeRowResult(identityUserSchema, userRow);

  if (Result.isFailure(userResult)) {
    return Result.fail(userResult.failure);
  }

  const user = userResult.success;

  const updatedUser = await db.orm.public.User.where((x) =>
    x.id.eq(user.id)
  ).updateFirst({ role: roleToDatabase[input.role] });

  const updatedResult = decodeRowResult(
    identityUserSchema,
    updatedUser === null
      ? null
      : {
          banned: updatedUser.banned,
          createdAt: updatedUser.createdAt,
          email: updatedUser.email,
          id: updatedUser.id,
          institution: user.institution,
          institutionId: updatedUser.institutionId,
          name: updatedUser.name,
          role: updatedUser.role,
          slug: updatedUser.slug,
          status: updatedUser.status,
          updatedAt: updatedUser.updatedAt,
        }
  );

  if (Result.isFailure(updatedResult)) {
    return Result.fail(updatedResult.failure);
  }

  const updated = updatedResult.success;

  if (input.role === "adviser" || input.role === "auditor") {
    await db.orm.public.StaffProfile.upsert({
      create: { slug: randomUUID(), userId: user.id },
      update: {},
      conflictOn: ["userId"],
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
          const row = await db.orm.public.Enrollment.where((x) =>
            and(x.student.some(userWhere(userId)), x.status.eq("graduated"))
          )
            .select("graduationDate")
            .orderBy([(x) => x.graduationDate.asc()])
            .first();

          if (!row) {
            return Result.succeed("regular");
          }

          return Result.succeed(
            row.graduationDate !== null &&
              new Date(row.graduationDate) <= graduationCutoff(now)
              ? "expired"
              : "limited"
          );
        }
      ),
    deactivateGraduates: (now) =>
      dbResultCall("could_not_change_the_account", async () => {
        const batch = await db.orm.public.User.where((x) =>
          and(
            x.role.eq("student"),
            x.status.in(["active", "pending_activation"]),
            x.enrollments.some(expiredGraduation(now))
          )
        )
          .select("id")
          .orderBy([(x) => x.id.asc()])
          .limit(100)
          .all();

        const users = await db.orm.public.User.where((x) =>
          x.id.in(batch.map((row) => row.id))
        ).updateAll({ status: "deactivated" });

        if (users.length > 0) {
          await db.orm.public.Session.where((x) =>
            x.userId.in(users.map((user) => user.id))
          ).deleteAndCount();
          await db.orm.public.AuditLog.createAll(
            users.map((user) => ({
              action: "student.graduate_deactivated",
              entityType: "user",
              entityId: user.id,
              entitySlug: user.slug,
              reason: "Six calendar months after official graduation",
              newValues: { status: user.status },
            }))
          );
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
        const users = await db.orm.public.User.where((x) =>
          role === null
            ? x.role.in(staffRoleValues)
            : x.role.eq(roleToDatabase[role])
        )
          .with(userSelect)
          .orderBy([(x) => x.name.asc()])
          .all();

        return Result.all(users.map(toStaffAccount));
      }),

    listStaffPage: (filter) =>
      dbResultCall("could_not_read_the_staff_accounts", async () => {
        const base = db.orm.public.User.where(staffListWhere(filter.search));
        const [counted, exceptionRows] = await Promise.all([
          base.aggregate((aggregate) => ({ total: aggregate.count() })),
          db.orm.public.User.where(staffExceptionWhere)
            .with(userSelect)
            .orderBy([(x) => x.name.asc(), (x) => x.id.asc()])
            .all(),
        ]);
        const window = pageWindowOf(filter, counted.total);
        const users =
          counted.total === 0
            ? []
            : await base
                .with(userSelect)
                .orderBy([(x) => x.name.asc(), (x) => x.id.asc()])
                .offset(window.offset)
                .limit(window.limit)
                .all();

        return Result.all({
          exceptions: Result.all(exceptionRows.map(toStaffAccount)),
          rows: Result.all(users.map(toStaffAccount)),
        }).pipe(
          Result.map((decoded) => ({
            ...pageResultOf(decoded.rows, filter, counted.total, window),
            exceptions: decoded.exceptions,
          }))
        );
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
        await db.orm.public.User.where((x) =>
          and(x.role.eq(DatabaseUserRole.admin), x.status.eq("active"))
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
    }),

    countActiveAuditors: Effect.tryPromise({
      catch: () => identityDatabaseError("could_not_change_the_account"),
      try: async () =>
        await db.orm.public.User.where((x) =>
          and(
            x.archivedAt.eq(null),
            x.banned.eq(false),
            x.role.eq(DatabaseUserRole.auditor),
            x.status.eq("active")
          )
        )
          .aggregate((a) => ({ total: a.count() }))
          .then((r) => r.total),
    }),

    notifyAuditorDeactivation: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const admins = await db.orm.public.User.where((x) =>
          and(
            x.archivedAt.eq(null),
            x.banned.eq(false),
            x.role.eq(DatabaseUserRole.admin),
            x.status.eq("active")
          )
        )
          .select("id")
          .all();

        if (admins.length === 0) {
          return Result.succeed(undefined);
        }

        const releasedText = `${input.released} unfinished verification ${input.released === 1 ? "request" : "requests"} returned to the shared queue.`;
        const revisionText = `${input.waitingRevisions} applicant ${input.waitingRevisions === 1 ? "revision remains" : "revisions remain"} waiting until resubmission.`;

        await db.orm.public.Notification.createAll(
          admins.map((admin) => ({
            body: `${input.name} was deactivated. ${releasedText} ${revisionText} Reason: ${input.reason}`,
            notificationType: "company_verification" as const,
            recipientId: admin.id,
            slug: randomUUID(),
            subjectId: BigInt(input.auditorId),
            subjectSlug: null,
            subjectType: "staff_account",
            title: "Company Auditor deactivated",
          }))
        );

        return Result.succeed(undefined);
      }),

    hasUserWithEmail: (email) =>
      Effect.tryPromise({
        catch: () => identityDatabaseError("could_not_read_the_user"),
        try: async () =>
          (await db.orm.public.User.where((x) => x.email.eq(email))
            .aggregate((a) => ({ total: a.count() }))
            .then((r) => r.total)) > 0,
      }),

    hasPendingInvitation: () => Effect.succeed(false),

    createInvitation: (input) =>
      dbResultCall("could_not_create_the_invitation", async () => {
        const parsed = parseFullName(input.name);
        const givenName = parsed?.givenName ?? input.name;
        const surname = parsed?.surname ?? input.name;

        const decoded = decodeRowResult(
          invitedUserRowSchema,
          await db.orm.public.User.select("email", "id", "name", "role").create(
            {
              email: input.email,
              givenName,
              middleName: parsed?.middleName ?? null,
              mustChangePassword: false,
              name: input.name,
              role: roleToDatabase[input.role],
              slug: randomUUID(),
              status: "pending_activation",
              surname,
            }
          )
        );

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const user = decoded.success;
        await db.orm.public.Job.create({
          jobType: "email_notification",
          subjectType: "activation",
          subjectId: user.id,
          idempotencyKey: `activation:${String(user.id)}`,
          nextAttemptAt: input.releaseAt,
        });

        if (input.role === "adviser" || input.role === "auditor") {
          await db.orm.public.StaffProfile.create({
            slug: randomUUID(),
            userId: user.id,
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
        const userRow = await db.orm.public.User.where(userWhere(input.userId))
          .select("id")
          .first();

        if (userRow === null) {
          throw identityNotFoundError("user_not_found");
        }

        const decoded = decodeRowResult(idRowSchema, userRow);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        const user = decoded.success;

        await db.orm.public.User.where((x) => x.id.eq(user.id)).updateFirst(
          input.active
            ? {
                banned: false,
                status: "active",
              }
            : {
                banned: true,
                invitationTokenExpiresAt: null,
                invitationTokenHash: null,
                status: "deactivated",
              }
        );

        if (!input.active) {
          await db.orm.public.Session.where((x) =>
            or(x.userId.eq(user.id), x.impersonatedById.eq(user.id))
          ).deleteAndCount();
          await db.orm.public.Verification.where((x) =>
            x.value.eq(String(user.id))
          ).deleteAndCount();
          await db.orm.public.Job.where((x) =>
            and(
              x.status.in(["pending", "retry"]),
              x.subjectId.eq(user.id),
              x.subjectType.in(["activation", "assisted_recovery"])
            )
          ).deleteAndCount();
        }

        return Result.succeed({ auditEvents: [accountAuditData(input)] });
      }),

    getAccountSecurity: (input) =>
      dbResultCall("could_not_read_the_account_security", async () => {
        const userRow = await db.orm.public.User.where(userWhere(input.userId))
          .select("email", "emailVerified", "id", "status", "twoFactorEnabled")
          .first();

        if (userRow === null) {
          return Result.succeed(null);
        }

        const userResult = decodeRowResult(accountSecurityRowSchema, userRow);

        if (Result.isFailure(userResult)) {
          return Result.fail(userResult.failure);
        }

        const user = userResult.success;

        const sessionRows = await db.orm.public.Session.where((x) =>
          and(x.expiresAt.gt(input.now), x.userId.eq(user.id))
        )
          .with(sessionSelect)
          .orderBy([(x) => x.createdAt.desc(), (x) => x.id.desc()])
          .all();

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

        const targetRow = await db.orm.public.Session.where((x) =>
          and(
            x.expiresAt.gt(input.now),
            x.id.eq(sessionId),
            x.userId.eq(actorId)
          )
        )
          .select("id", "ipAddress", "token", "userAgent")
          .first();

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

        await db.orm.public.Session.where((x) =>
          x.id.eq(target.id)
        ).deleteFirst();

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

          const deleted = await db.orm.public.Session.where((x) =>
            and(x.token.neq(input.currentSessionToken), x.userId.eq(actorId))
          ).deleteAndCount();

          return {
            auditEvents: [
              {
                action: "account.sessions_revoke",
                actorId: input.actorId,
                actorRole: input.actorRole,
                metadata: { revoked: deleted },
                outcome: "done",
                targetId: input.actorId,
                targetType: "user",
              },
            ] satisfies AuditInput[],
            revocation: { revoked: deleted },
          };
        },
      }),

    findAdminsForDeployment: Effect.tryPromise({
      catch: (cause) => asIdentityError(cause, "could_not_read_the_account"),
      try: async () => {
        const rows = await db.orm.public.User.where((x) =>
          and(
            x.role.eq(DatabaseUserRole.admin),
            x.status.in(["active", "pending_activation"])
          )
        )
          .select("email", "id", "institutionId", "slug", "status")
          .limit(2)
          .all();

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
        await db.orm.public.User.where((x) =>
          x.id.eq(input.adminId)
        ).updateFirst({
          banReason: input.reason,
          banned: true,
          status: "deactivated",
        });
        await db.orm.public.Session.where((x) =>
          or(x.impersonatedById.eq(input.adminId), x.userId.eq(input.adminId))
        ).deleteAndCount();

        return Result.succeed(undefined);
      }),

    createDeploymentAdmin: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const successorResult = decodeRowResult(
          deploymentAdminRowSchema,
          await db.orm.public.User.select("email", "id", "slug").create({
            email: input.email,
            emailVerified: true,
            givenName: input.givenName,
            institutionId: input.institutionId,
            name: input.name,
            role: DatabaseUserRole.admin,
            slug: input.slug,
            status: "active",
            surname: input.surname,
          })
        );

        if (Result.isFailure(successorResult)) {
          return Result.fail(successorResult.failure);
        }

        const successor = successorResult.success;

        await db.orm.public.Account.create({
          accountId: String(successor.id),
          password: input.passwordHash,
          providerId: "credential",
          userId: successor.id,
        });

        return Result.succeed(successor);
      }),

    recordDeploymentAudit: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        await db.orm.public.AuditLog.create({
          action: input.action,
          entityId: input.entityId,
          entityType: "user",
          newValues: { admin: input.newAdminSlug },
          previousValues: { admin: input.previousAdminSlug },
          reason: input.reason,
        });

        return Result.succeed(undefined);
      }),

    getAccountProfile: (userId) =>
      dbResultCall("could_not_read_the_account", async () => {
        const row = await db.orm.public.User.where(userWhere(userId))
          .select("email", "id", "name", "phoneNumber")
          .first();

        return row === null
          ? Result.succeed(null)
          : decodeRowResult(accountProfileRowSchema, row);
      }),

    updateDisplayName: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const row = await db.orm.public.User.where(userWhere(input.userId))
          .select("id")
          .first();

        if (row === null) {
          throw identityNotFoundError("user_not_found");
        }

        const decoded = decodeRowResult(idRowSchema, row);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        await db.orm.public.User.where((x) =>
          x.id.eq(decoded.success.id)
        ).updateFirst({ name: input.name });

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

    updateAdminContactNumber: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const row = await db.orm.public.User.where(userWhere(input.userId))
          .select("id")
          .first();

        if (row === null) {
          throw identityNotFoundError("user_not_found");
        }

        const decoded = decodeRowResult(idRowSchema, row);

        if (Result.isFailure(decoded)) {
          return Result.fail(decoded.failure);
        }

        await db.orm.public.User.where((x) =>
          x.id.eq(decoded.success.id)
        ).updateFirst({ phoneNumber: input.phoneNumber });

        return Result.succeed({
          auditEvents: [
            {
              action: "account.profile.update",
              actorId: input.actorId,
              actorRole: input.actorRole,
              metadata: { field: "contactNumber" },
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
        const row = await db.orm.public.User.where(
          invitationActivationWhere(input)
        )
          .select("id", "role")
          .first();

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
        const updated = await db.orm.public.User.where((x) =>
          x.id.eq(input.id)
        ).updateAndCount({
          emailVerified: true,
          invitationTokenExpiresAt: null,
          invitationTokenHash: null,
          mustChangePassword: false,
          status: "active",
        });

        if (updated === 0) {
          return Result.succeed(false);
        }

        await db.orm.public.Account.create({
          accountId: String(input.id),
          password: input.passwordHash,
          providerId: "credential",
          userId: input.id,
        });

        return Result.succeed(true);
      }),

    findRecoveryAdmin: (userId) =>
      dbResultCall("could_not_read_the_account", async () => {
        const id = toBigIntId(userId);

        if (id === null) {
          return Result.succeed(null);
        }

        const row = await db.orm.public.User.where((x) =>
          and(
            x.archivedAt.eq(null),
            x.banned.eq(false),
            x.id.eq(id),
            x.role.eq("admin"),
            x.status.eq("active")
          )
        )
          .select("institutionId")
          .first();

        return row === null
          ? Result.succeed(null)
          : decodeRowResult(recoveryAdminRowSchema, row);
      }),

    findRecoveryTarget: (input) =>
      dbResultCall("could_not_read_the_account", async () => {
        const row = await db.orm.public.User.where((x) =>
          and(
            recoveryEligibleWhere(x),
            input.institutionId === null
              ? and()
              : x.institutionId.eq(input.institutionId),
            x.accounts.some((a) => a.providerId.eq("credential")),
            x.email.eq(input.email)
          )
        )
          .select("email", "id")
          .first();

        return row === null
          ? Result.succeed(null)
          : decodeRowResult(recoveryTargetRowSchema, row);
      }),

    storeRecoveryChallenge: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const value = String(input.userId);

        await db.execute(
          db.raw
            .sql`SELECT pg_advisory_xact_lock(hashtext('assisted-recovery'),hashtext(${value}))`
            .affectedCount()
            .build()
        );
        await db.orm.public.Verification.where((x) =>
          and(
            x.identifier.like(`${input.previousIdentifierPrefix}%`),
            x.value.eq(value)
          )
        ).deleteAndCount();
        await db.orm.public.Verification.create({
          createdAt: input.createdAt,
          expiresAt: input.expiresAt,
          identifier: input.identifier,
          value,
        });

        return Result.succeed(undefined);
      }),

    enqueueRecoveryEmail: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        await db.orm.public.Job.create({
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
        });

        return Result.succeed(undefined);
      }),

    findRecoveryChallenge: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const row = await db.orm.public.Verification.where((x) =>
          and(x.expiresAt.gt(input.now), x.identifier.eq(input.identifier))
        )
          .select("createdAt", "id", "value")
          .first();

        return row === null
          ? Result.succeed(null)
          : decodeRowResult(recoveryChallengeRowSchema, row);
      }),

    replaceRecoveryCredential: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        const targetRow = await db.orm.public.User.where((x) =>
          x.id.eq(input.userId)
        )
          .select("id", "role")
          .first();

        const consumed = await db.orm.public.Verification.where((x) =>
          and(
            x.expiresAt.gt(input.now),
            x.id.eq(input.challengeId),
            x.identifier.eq(input.identifier)
          )
        ).deleteAndCount();

        if (targetRow === null || consumed === 0) {
          return Result.succeed(null);
        }

        const targetResult = decodeRowResult(recoveryUserRowSchema, targetRow);

        if (Result.isFailure(targetResult)) {
          return Result.fail(targetResult.failure);
        }

        const target = targetResult.success;

        const changed = await db.orm.public.Account.where((x) =>
          and(
            x.providerId.eq("credential"),
            x.updatedAt.lte(input.createdAt),
            x.userId.eq(target.id)
          )
        ).updateAndCount({ password: input.passwordHash });

        if (changed === 0) {
          return Result.succeed(null);
        }

        await db.orm.public.Session.where((x) =>
          or(x.userId.eq(target.id), x.impersonatedById.eq(target.id))
        ).deleteAndCount();
        await db.orm.public.Verification.where((x) =>
          and(
            x.identifier.like(`${input.resetPasswordPrefix}%`),
            x.value.eq(String(target.id))
          )
        ).deleteAndCount();
        await db.orm.public.User.where((x) => x.id.eq(target.id)).updateFirst({
          mustChangePassword: false,
        });

        return Result.succeed({
          id: target.id,
          role: roleToDomain[target.role],
        });
      }),

    storeMfaEnrollmentSetup: (input) =>
      dbResultCall("could_not_change_the_account", async () => {
        await db.orm.public.Verification.create({
          expiresAt: input.expiresAt,
          identifier: input.identifier,
          value: input.value,
        });

        return Result.succeed(undefined);
      }),

    readMfaEnrollmentSetup: (input) =>
      dbResultCall("could_not_read_the_account", async () => {
        const row = await db.orm.public.Verification.where((x) =>
          x.identifier.eq(input.identifier)
        )
          .select("expiresAt", "value")
          .orderBy([(x) => x.id.desc()])
          .first();

        if (row === null || row.expiresAt.getTime() <= input.now.getTime()) {
          return Result.succeed(null);
        }

        return Result.succeed(row.value);
      }),

    deleteMfaEnrollmentSetup: (identifier) =>
      dbResultCall("could_not_change_the_account", async () => {
        await db.orm.public.Verification.where((x) =>
          x.identifier.eq(identifier)
        ).deleteAndCount();

        return Result.succeed(undefined);
      }),
  }) satisfies DirectIdentityRepository;

const invitationActivationWhere = (input: {
  invitationTokenHash: string;
  now: Date;
}) =>
  ((x) =>
    and(
      x.archivedAt.eq(null),
      x.banned.eq(false),
      x.invitationTokenExpiresAt.gt(input.now),
      x.invitationTokenHash.eq(input.invitationTokenHash),
      x.role.in(["student", "adviser", "auditor"]),
      x.status.eq("pending_activation")
    )) satisfies UserPredicate;

const recoveryEligibleWhere: UserPredicate = (x) =>
  and(
    x.archivedAt.eq(null),
    x.banned.eq(false),
    x.emailVerified.eq(true),
    x.role.in(["student", "adviser", "auditor", "company_representative"]),
    x.status.eq("active")
  );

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
    userExists: (userId) => runOnRepository((repo) => repo.userExists(userId)),
    listStaff: (role) => runOnRepository((repo) => repo.listStaff(role)),
    listStaffPage: (filter) =>
      runOnRepository((repo) => repo.listStaffPage(filter)),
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
    updateAdminContactNumber: (input) =>
      runOnRepository((repo) => repo.updateAdminContactNumber(input)),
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
