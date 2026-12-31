import { and, or } from "@catalyst-v2/db";
import type { IdentityDatabaseReason } from "@core/modules/identity/application/identity-errors";
import {
  identityDatabaseError,
  isIdentityError,
} from "@core/modules/identity/application/identity-errors";
import type {
  AuthorityAccountWorkflowContract,
  AuthorityAccountIdentity,
} from "@core/modules/identity/application/ports/authority-account-workflow";
import { toBigIntId } from "@core/shared/keys";
import type { DatabaseClient } from "@core/shared/transaction";
import { withActiveDatabase } from "@core/shared/transaction";
import { Effect } from "effect";

const active = { banned: false, status: "active" } as const;

const asIdentityError = (cause: unknown, reason: IdentityDatabaseReason) =>
  isIdentityError(cause) ? cause : identityDatabaseError(reason, cause);

const onDatabase = <A>(
  reason: IdentityDatabaseReason,
  work: (db: DatabaseClient) => Promise<A>
) =>
  withActiveDatabase((db) =>
    Effect.tryPromise({
      catch: (cause) => asIdentityError(cause, reason),
      try: async () => await work(db),
    })
  );

const identityOf = (user: {
  email: string;
  id: bigint;
  institutionId: bigint | null;
  name: string;
  role: string;
}) =>
  ({
    email: user.email,
    id: String(user.id),
    institutionId:
      user.institutionId === null ? null : String(user.institutionId),
    name: user.name,
    role: user.role,
  }) satisfies AuthorityAccountIdentity;

const findActiveAuthorityAccountImpl = async (
  db: DatabaseClient,
  input: { role: string; userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return null;
  }

  const user = await db.orm.public.User.select(
    "email",
    "id",
    "institutionId",
    "name",
    "role"
  )
    .where({ ...active, archivedAt: null, id: userId })
    .first();

  if (user === null || user.role !== input.role) {
    return null;
  }

  return identityOf(user);
};

const findAccountContactImpl = async (
  db: DatabaseClient,
  input: { userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return null;
  }

  const user = await db.orm.public.User.select("email", "id", "role")
    .where({ id: userId })
    .first();

  return user === null
    ? null
    : { email: user.email, id: String(user.id), role: user.role };
};

const isEmailTakenImpl = async (
  db: DatabaseClient,
  input: { email: string; excludeUserId: string }
) => {
  const excludeUserId = toBigIntId(input.excludeUserId);

  if (excludeUserId === null) {
    return true;
  }

  const user = await db.orm.public.User.select("id")
    .where((u) => and(u.email.ilike(input.email), u.id.neq(excludeUserId)))
    .first();

  return user !== null;
};

const lockActiveAuthorityAccountImpl = async (
  db: DatabaseClient,
  input: { institutionId: string; userId: string }
) => {
  const userId = toBigIntId(input.userId);
  const institutionId = toBigIntId(input.institutionId);

  if (userId === null || institutionId === null) {
    return null;
  }

  await db.orm.public.User.select("id")
    .where({ id: userId })
    .forUpdate()
    .first();

  const user = await db.orm.public.User.select(
    "email",
    "id",
    "institutionId",
    "name",
    "role"
  )
    .where((u) =>
      and(
        u.banned.eq(false),
        u.status.eq("active"),
        u.archivedAt.eq(null),
        u.id.eq(userId),
        or(u.institutionId.eq(institutionId), u.institutionId.eq(null))
      )
    )
    .first();

  return user === null ? null : identityOf(user);
};

const issueAuthorityEmailProofImpl = async (
  db: DatabaseClient,
  input: {
    expiresAt: Date;
    identifier: string;
    now: Date;
    recentSince: Date;
    userId: string;
    value: string;
  }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return false;
  }

  await db.orm.public.User.select("id")
    .where({ id: userId })
    .forUpdate()
    .first();

  const recent = await db.orm.public.Verification.select("id")
    .where((v) =>
      and(v.createdAt.gt(input.recentSince), v.identifier.eq(input.identifier))
    )
    .first();

  if (recent !== null) {
    return false;
  }

  await db.orm.public.Verification.where({
    identifier: input.identifier,
  }).updateAndCount({ expiresAt: input.now });
  await db.orm.public.Verification.create({
    expiresAt: input.expiresAt,
    identifier: input.identifier,
    value: input.value,
  });

  return true;
};

const consumeAuthorityEmailProofImpl = async (
  db: DatabaseClient,
  input: { identifier: string; now: Date; value: string }
) => {
  const result = await db.orm.public.Verification.where((v) =>
    and(
      v.expiresAt.gt(input.now),
      v.identifier.eq(input.identifier),
      v.value.eq(input.value)
    )
  ).updateAndCount({ expiresAt: input.now });

  return result === 1;
};

const updateAccountEmailImpl = async (
  db: DatabaseClient,
  input: { email: string; userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return;
  }

  await db.orm.public.User.where({ id: userId }).updateFirst({
    email: input.email,
    emailVerified: true,
  });
};

const updateAccountNameImpl = async (
  db: DatabaseClient,
  input: { name: string; userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return;
  }

  await db.orm.public.User.where({ id: userId }).updateFirst({
    name: input.name,
  });
};

const deactivateRepresentativeAccountImpl = async (
  db: DatabaseClient,
  input: { userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return false;
  }

  const user = await db.orm.public.User.select("banned", "id", "role", "status")
    .where({ id: userId })
    .first();

  if (
    user === null ||
    user.role !== "company_representative" ||
    user.status === "deactivated" ||
    user.banned
  ) {
    return false;
  }

  await db.orm.public.User.where({ id: user.id }).updateFirst({
    banned: true,
    invitationTokenExpiresAt: null,
    invitationTokenHash: null,
    status: "deactivated",
  });
  await db.orm.public.Session.where((s) =>
    or(s.impersonatedById.eq(user.id), s.userId.eq(user.id))
  ).deleteAndCount();
  await db.orm.public.Verification.where({
    value: String(user.id),
  }).deleteAndCount();
  await db.orm.public.Job.where((j) =>
    and(
      j.status.in(["pending", "retry"]),
      j.subjectId.eq(user.id),
      j.subjectType.in(["activation", "assisted_recovery"])
    )
  ).deleteAndCount();

  return true;
};

const revokeAccountSessionsImpl = async (
  db: DatabaseClient,
  input: { userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return 0;
  }

  const deleted = await db.orm.public.Session.where((s) =>
    or(s.impersonatedById.eq(userId), s.userId.eq(userId))
  ).deleteAndCount();

  return deleted;
};

export const createPrismaAuthorityAccountWorkflow = () =>
  ({
    consumeAuthorityEmailProof: (input) =>
      onDatabase(
        "could_not_change_the_account",
        async (db) => await consumeAuthorityEmailProofImpl(db, input)
      ),
    deactivateRepresentativeAccount: (input) =>
      onDatabase(
        "could_not_change_the_account",
        async (db) => await deactivateRepresentativeAccountImpl(db, input)
      ),
    findAccountContact: (input) =>
      onDatabase(
        "could_not_read_the_user",
        async (db) => await findAccountContactImpl(db, input)
      ),
    findActiveAuthorityAccount: (input) =>
      onDatabase(
        "could_not_read_the_account",
        async (db) => await findActiveAuthorityAccountImpl(db, input)
      ),
    isEmailTaken: (input) =>
      onDatabase(
        "could_not_read_the_account",
        async (db) => await isEmailTakenImpl(db, input)
      ),
    issueAuthorityEmailProof: (input) =>
      onDatabase(
        "could_not_change_the_account",
        async (db) => await issueAuthorityEmailProofImpl(db, input)
      ),
    lockActiveAuthorityAccount: (input) =>
      onDatabase(
        "could_not_change_the_account",
        async (db) => await lockActiveAuthorityAccountImpl(db, input)
      ),
    revokeAccountSessions: (input) =>
      onDatabase(
        "could_not_sign_out_the_session",
        async (db) => await revokeAccountSessionsImpl(db, input)
      ),
    updateAccountEmail: (input) =>
      onDatabase("could_not_change_the_account", async (db) => {
        await updateAccountEmailImpl(db, input);
      }),
    updateAccountName: (input) =>
      onDatabase("could_not_change_the_account", async (db) => {
        await updateAccountNameImpl(db, input);
      }),
  }) satisfies AuthorityAccountWorkflowContract;
