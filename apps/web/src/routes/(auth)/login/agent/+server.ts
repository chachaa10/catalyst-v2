import { randomBytes } from "node:crypto";

import { dev } from "$app/env";
import { redirect } from "@sveltejs/kit";
import { makeSignature } from "better-auth/crypto";

import {
  DEV_ACCOUNT_ORDER,
  devLoginAvailable,
  devRoleAlias,
} from "#lib/server/dev-login.server.ts";
import { roleHomeFor } from "#lib/server/role-guard.ts";
import { settle } from "#lib/settle.ts";
import { ENV } from "@/env.server";
import { db } from "@/services";

import type { RequestHandler } from "./$types";

const SESSION_TTL_SECONDS = 24 * 60 * 60;

const plain = (status: number, message: string) =>
  new Response(message, {
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
    status,
  });

const safeNext = (value: string | null) => {
  if (value === null) {
    return null;
  }

  const trimmed = value.trim();

  if (
    trimmed.length === 0 ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/login") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001F\u007F]/u.test(trimmed)
  ) {
    return null;
  }

  return trimmed;
};

const accountAlias = (value: string) => {
  const normalized = value.trim().toLowerCase();

  return DEV_ACCOUNT_ORDER.find((entry) => {
    if (entry.slug.toLowerCase() === normalized) {
      return true;
    }

    return normalized === "admin" && entry.role === "admin";
  });
};

const resolveAccount = async (account: string) => {
  const normalized = account.trim().toLowerCase();

  const users = await db.orm.public.User.select(
    "email",
    "emailVerified",
    "id",
    "role",
    "slug"
  )
    .where({ archivedAt: null, status: "active" })
    .where((user) => user.slug.in(DEV_ACCOUNT_ORDER.map((entry) => entry.slug)))
    .all();

  const bySlug = new Map(users.map((user) => [String(user.slug), user]));

  for (const entry of DEV_ACCOUNT_ORDER) {
    const user = bySlug.get(entry.slug);

    if (user === undefined || user.role !== entry.role) {
      continue;
    }

    const localPart = user.email.split("@")[0]?.toLowerCase() ?? "";
    const aliasMatch = accountAlias(normalized)?.slug === entry.slug;

    if (
      entry.slug.toLowerCase() === normalized ||
      user.email.toLowerCase() === normalized ||
      localPart === normalized ||
      aliasMatch
    ) {
      return user;
    }
  }

  return null;
};

export const GET: RequestHandler = async ({ cookies, url }) => {
  if (!devLoginAvailable(dev, ENV.APP_ENV)) {
    return plain(404, "Agent sign-in is not available.");
  }

  const roleParam = url.searchParams.get("role");
  const accountParam = url.searchParams.get("account");

  const requestedRole =
    roleParam === null || roleParam.trim() === ""
      ? null
      : devRoleAlias(roleParam);

  if (roleParam !== null && roleParam.trim() !== "" && requestedRole === null) {
    return plain(
      400,
      "Unknown role. Use admin, adviser, auditor, company-representative, or student."
    );
  }

  let target = null;

  if (accountParam !== null && accountParam.trim() !== "") {
    target = await resolveAccount(accountParam);

    if (
      target !== null &&
      requestedRole !== null &&
      target.role !== requestedRole
    ) {
      target = null;
    }
  } else if (requestedRole === null) {
    return plain(
      400,
      "Choose a role or account. Example: /login/agent?role=student&next=/student/postings"
    );
  } else {
    const entry = DEV_ACCOUNT_ORDER.find(
      (candidate) => candidate.role === requestedRole
    );

    if (entry !== undefined) {
      target = await resolveAccount(entry.slug);
    }
  }

  if (target === null) {
    return plain(
      404,
      "Development account not found. Check the role or account, then run bun run db:seed."
    );
  }

  if (!target.emailVerified) {
    return plain(403, "This development account is not email verified.");
  }

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  const created = await settle(
    async () =>
      await db.orm.public.Session.create({
        expiresAt,
        token,
        userId: target.id,
      })
  );

  if (!created.ok) {
    return plain(503, "Could not create the development session. Try again.");
  }

  const signature = await settle(
    async () => await makeSignature(token, ENV.BETTER_AUTH_SECRET)
  );

  if (!signature.ok) {
    return plain(503, "Could not sign the development session. Try again.");
  }

  const secure = (ENV.BETTER_AUTH_URL ?? "").startsWith("https://");

  cookies.set(
    secure ? "__Secure-better-auth.session_token" : "better-auth.session_token",
    `${token}.${signature.value}`,
    {
      httpOnly: true,
      maxAge: SESSION_TTL_SECONDS,
      path: "/",
      sameSite: "lax",
      secure,
    }
  );

  redirect(
    303,
    safeNext(url.searchParams.get("next")) ?? roleHomeFor(target.role)
  );
};
