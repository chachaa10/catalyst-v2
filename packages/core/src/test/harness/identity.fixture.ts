import type { Database } from "@catalyst-v2/db";
import { RoleScope, UserRole, UserState } from "@catalyst-v2/db/generated";

const unique = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

export const seedSecondAdmin = async (db: Database) => {
  const userId = unique("admin");
  await db.user.create({
    data: {
      email: `${userId}@test.local`,
      emailVerified: true,
      id: userId,
      name: "Bo Admin",
      state: UserState.active,
    },
  });

  const assignment = await db.userRoleAssignment.create({
    data: {
      grantedBy: userId,
      role: UserRole.ADMIN,
      scopeId: null,
      scopeType: RoleScope.GLOBAL,
      userId,
    },
  });

  return {
    assignmentId: assignment.id,
    role: "admin",
    scopeId: null,
    scopeType: "global",
    userId,
  };
};

export const seedSession = async (db: Database, userId: string) => {
  const session = await db.session.create({
    data: {
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      id: unique("session"),
      token: unique("token"),
      userId,
    },
  });

  return session.id;
};
