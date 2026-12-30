import type { Role } from "@core/shared/roles";
import type { DatabaseClient } from "@core/shared/transaction";

export interface DevLoginUser {
  readonly email: string;
  readonly emailVerified: boolean;
  readonly id: string;
  readonly name: string;
  readonly role: Role;
  readonly slug: string;
}

export const devLoginUsers = async (
  db: DatabaseClient,
  slugs: readonly string[]
) => {
  const rows = await db.orm.public.User.select(
    "email",
    "emailVerified",
    "id",
    "name",
    "role",
    "slug"
  )
    .where({ archivedAt: null, status: "active" })
    .where((user) => user.slug.in(slugs))
    .all();

  return rows.map((row) => ({
    email: row.email,
    emailVerified: row.emailVerified,
    id: String(row.id),
    name: row.name,
    role: row.role,
    slug: String(row.slug),
  }));
};

export const systemActorId = async (db: DatabaseClient) => {
  const row = await db.orm.public.User.select("id")
    .where({ role: "admin", status: "active" })
    .first();

  return row === null ? null : String(row.id);
};

export const verificationValue = async (
  db: DatabaseClient,
  identifier: string
) => {
  const row = await db.orm.public.Verification.select("value")
    .where({ identifier })
    .where((entry) => entry.expiresAt.gt(new Date()))
    .first();

  return row?.value ?? null;
};

export const verifiedTwoFactorSecret = async (
  db: DatabaseClient,
  userId: string
) => {
  const row = await db.orm.public.TwoFactor.select("id", "secret")
    .where({ userId: BigInt(userId), verified: true })
    .first();

  return row === null
    ? null
    : { id: String(row.id), secret: row.secret };
};

export const hasVerifiedTwoFactor = async (
  db: DatabaseClient,
  userId: string
) => {
  const row = await db.orm.public.TwoFactor.select("id")
    .where({ userId: BigInt(userId), verified: true })
    .first();

  return row !== null;
};

export const setUserTwoFactorEnabled = async (
  db: DatabaseClient,
  input: { enabled: boolean; userId: string }
) => {
  await db.orm.public.User.where({ id: BigInt(input.userId) }).updateFirst({
    twoFactorEnabled: input.enabled,
  });
};

export const createVerifiedTwoFactor = async (
  db: DatabaseClient,
  input: { backupCodes: string; secret: string; userId: string }
) => {
  await db.orm.public.TwoFactor.create({
    backupCodes: input.backupCodes,
    failedVerificationCount: 0,
    lockedUntil: null,
    secret: input.secret,
    userId: BigInt(input.userId),
    verified: true,
  });
};

export const updateVerifiedTwoFactor = async (
  db: DatabaseClient,
  input: { backupCodes: string; id: string; secret: string }
) => {
  await db.orm.public.TwoFactor.where({ id: BigInt(input.id) }).updateFirst({
    backupCodes: input.backupCodes,
    failedVerificationCount: 0,
    lockedUntil: null,
    secret: input.secret,
    verified: true,
  });
};

export const userRoleForEmail = async (db: DatabaseClient, email: string) => {
  const row = await db.orm.public.User.select("role")
    .where({ email: email.toLowerCase() })
    .first();

  return row?.role ?? null;
};

export const userBySlug = async (db: DatabaseClient, slug: string) => {
  const row = await db.orm.public.User.select("email", "id", "role")
    .where({ slug })
    .first();

  return row === null
    ? null
    : { email: row.email, id: String(row.id), role: row.role };
};

export const userSlugById = async (db: DatabaseClient, userId: string) => {
  const row = await db.orm.public.User.select("slug")
    .where({ id: BigInt(userId) })
    .first();

  return row === null ? null : String(row.slug);
};

export const activateUser = async (db: DatabaseClient, userId: string) => {
  const row = await db.orm.public.User.where({ id: BigInt(userId) })
    .updateFirst({ status: "active" });

  return row !== null;
};

export const deleteUser = async (db: DatabaseClient, userId: string) => {
  await db.orm.public.User.where({ id: BigInt(userId) }).deleteFirst();
};

export const hasUserWithEmail = async (db: DatabaseClient, email: string) => {
  const pattern = email.replaceAll(/[%_\\]/gu, "\\$&");

  const row = await db.orm.public.User.where((user) =>
    user.email.ilike(pattern)
  ).first();

  return row !== null;
};

export const createDevSession = async (
  db: DatabaseClient,
  input: { expiresAt: Date; token: string; userId: string }
) => {
  await db.orm.public.Session.create({
    expiresAt: input.expiresAt,
    token: input.token,
    userId: BigInt(input.userId),
  });
};
