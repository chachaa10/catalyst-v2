import { createPrismaClient, deriveDisplayName } from "@catalyst-v2/db";
import { hashPassword } from "better-auth/crypto";

import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./admin.fixture";
import { guardE2eDatabase } from "./env";

export type AuthRole =
  | "adviser"
  | "auditor"
  | "company_representative"
  | "student";

export interface AuthRoleUser {
  email: string;
  givenName: string;
  home: string;
  name: string;
  password: string;
  role: AuthRole;
  slug: string;
  surname: string;
}

export const AUTH_ROLE_ADMIN = {
  email: E2E_ADMIN_EMAIL,
  home: "/admin",
  name: "E2E Admin",
  password: E2E_ADMIN_PASSWORD,
  role: "admin",
} as const;

export const AUTH_ROLE_USERS: AuthRoleUser[] = [
  {
    email: "mikaela.ramos@catalyst.seed",
    givenName: "Mikaela",
    home: "/student",
    name: "Mikaela Ramos",
    password: "RoleStudent1234!",
    role: "student",
    slug: "e2e-role-student",
    surname: "Ramos",
  },
  {
    email: "jose.aquino@catalyst.seed",
    givenName: "Jose",
    home: "/adviser",
    name: "Jose Aquino",
    password: "RoleAdviser1234!",
    role: "adviser",
    slug: "e2e-role-adviser",
    surname: "Aquino",
  },
  {
    email: "rafael.mendoza@catalyst.seed",
    givenName: "Rafael",
    home: "/company-representative",
    name: "Rafael Mendoza",
    password: "RoleEmployer1234!",
    role: "company_representative",
    slug: "e2e-role-employer",
    surname: "Mendoza",
  },
  {
    email: "denise.villanueva@catalyst.seed",
    givenName: "Denise",
    home: "/auditor",
    name: "Denise Villanueva",
    password: "RoleManager1234!",
    role: "auditor",
    slug: "e2e-role-company-manager",
    surname: "Villanueva",
  },
];

export interface SeededAuthRoleUser extends AuthRoleUser {
  displayName: string;
  id: bigint;
}

export const seedAuthRolesFixture = async (
  databaseUrl: string,
  roleUsers: readonly AuthRoleUser[] = AUTH_ROLE_USERS
) => {
  const url = guardE2eDatabase(databaseUrl);
  const db = createPrismaClient({ DATABASE_URL: url });

  const institution = await db.institution.findUniqueOrThrow({
    where: { slug: "main" },
  });

  const termsPolicy = await db.policyDocument.findUniqueOrThrow({
    where: { slug: "e2e-terms-and-conditions-v1" },
  });

  const privacyPolicy = await db.policyDocument.findUniqueOrThrow({
    where: { slug: "e2e-data-privacy-notice-v1" },
  });

  const users = await Promise.all(
    roleUsers.map(async (entry) => {
      const name = deriveDisplayName({
        givenName: entry.givenName,
        surname: entry.surname,
      });

      const fields = {
        archivedAt: null,
        birthday: new Date("2003-04-05"),
        gender: "Female",
        phoneNumber: "09171234567",
        banned: false,
        email: entry.email,
        emailVerified: true,
        givenName: entry.givenName,
        institutionId: institution.id,
        mustChangePassword: false,
        name,
        role: entry.role,
        status: "active" as const,
        surname: entry.surname,
        termsPolicyId: termsPolicy.id,
      };

      const user = await db.user.upsert({
        where: { slug: entry.slug },
        create: { slug: entry.slug, ...fields },
        update: fields,
      });

      const passwordHash = await hashPassword(entry.password);

      await db.account.upsert({
        where: {
          providerId_accountId: {
            accountId: String(user.id),
            providerId: "credential",
          },
        },
        create: {
          accountId: String(user.id),
          password: passwordHash,
          providerId: "credential",
          userId: user.id,
        },
        update: { password: passwordHash },
      });

      await db.policyAcceptance.upsert({
        where: {
          userId_termsPolicyId_privacyPolicyId: {
            privacyPolicyId: privacyPolicy.id,
            termsPolicyId: termsPolicy.id,
            userId: user.id,
          },
        },
        create: {
          privacyPolicyId: privacyPolicy.id,
          termsPolicyId: termsPolicy.id,
          userId: user.id,
        },
        update: {},
      });

      return { ...entry, displayName: name, id: user.id };
    })
  );

  await db.$disconnect();

  return { institution, privacyPolicy, termsPolicy, users };
};
