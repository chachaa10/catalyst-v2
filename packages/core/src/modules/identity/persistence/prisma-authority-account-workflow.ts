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

  const user = await db.user.findFirst({
    select: {
      email: true,
      id: true,
      institutionId: true,
      name: true,
      role: true,
    },
    where: {
      ...active,
      archivedAt: null,
      id: userId,
    },
  });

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

  const user = await db.user.findUnique({
    select: { email: true, id: true, role: true },
    where: { id: userId },
  });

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

  const user = await db.user.findFirst({
    select: { id: true },
    where: {
      email: { equals: input.email, mode: "insensitive" },
      id: { not: excludeUserId },
    },
  });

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

  await db.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;

  const user = await db.user.findFirst({
    select: {
      email: true,
      id: true,
      institutionId: true,
      name: true,
      role: true,
    },
    where: {
      ...active,
      archivedAt: null,
      id: userId,
      OR: [{ institutionId }, { institutionId: null }],
    },
  });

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

  await db.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;

  const recent = await db.verification.findFirst({
    select: { id: true },
    where: {
      createdAt: { gt: input.recentSince },
      identifier: input.identifier,
    },
  });

  if (recent !== null) {
    return false;
  }

  await db.verification.updateMany({
    data: { expiresAt: input.now },
    where: { identifier: input.identifier },
  });
  await db.verification.create({
    data: {
      expiresAt: input.expiresAt,
      identifier: input.identifier,
      value: input.value,
    },
  });

  return true;
};

const consumeAuthorityEmailProofImpl = async (
  db: DatabaseClient,
  input: { identifier: string; now: Date; value: string }
) => {
  const result = await db.verification.updateMany({
    data: { expiresAt: input.now },
    where: {
      expiresAt: { gt: input.now },
      identifier: input.identifier,
      value: input.value,
    },
  });

  return result.count === 1;
};

const updateAccountEmailImpl = async (
  db: DatabaseClient,
  input: { email: string; userId: string }
) => {
  const userId = toBigIntId(input.userId);

  if (userId === null) {
    return;
  }

  await db.user.update({
    data: { email: input.email, emailVerified: true },
    where: { id: userId },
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

  await db.user.update({
    data: { name: input.name },
    where: { id: userId },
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

  const user = await db.user.findFirst({
    select: { banned: true, id: true, role: true, status: true },
    where: { id: userId },
  });

  if (
    user === null ||
    user.role !== "company_representative" ||
    user.status === "deactivated" ||
    user.banned
  ) {
    return false;
  }

  await db.user.update({
    data: {
      banned: true,
      invitationTokenExpiresAt: null,
      invitationTokenHash: null,
      status: "deactivated",
    },
    where: { id: user.id },
  });
  await db.session.deleteMany({
    where: { OR: [{ impersonatedById: user.id }, { userId: user.id }] },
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

  const deleted = await db.session.deleteMany({
    where: { OR: [{ impersonatedById: userId }, { userId }] },
  });

  return deleted.count;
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
