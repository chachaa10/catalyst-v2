import type { Actor, Role } from "@catalyst-v2/core/identity";
import { error, redirect } from "@sveltejs/kit";

interface GuardUser {
  emailVerified: boolean;
}

interface GuardData<User extends GuardUser> {
  actor: Actor | null;
  user: User | null;
}

export const guardRole = <User extends GuardUser>(
  data: GuardData<User>,
  role: Role
) => {
  if (!data.user) {
    redirect(307, "/login");
  }

  if (!data.user.emailVerified) {
    redirect(307, "/login?verify=1");
  }

  if (!data.actor || data.actor.role !== role) {
    error(403, "Forbidden");
  }

  return { actor: data.actor, user: data.user };
};

const roleHome = {
  admin: "/admin",
  adviser: "/adviser",
  company_manager: "/company-manager",
  employer: "/employer",
  student: "/student",
} as const satisfies Record<Role, string>;

export const roleHomeFor = (role: Role) => roleHome[role];
