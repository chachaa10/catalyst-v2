import { randomBytes } from "node:crypto";

import { dev } from "$app/env";
import { createDevSession, devLoginUsers } from "@catalyst-v2/core/identity";
import { redirect } from "@sveltejs/kit";
import type { Cookies } from "@sveltejs/kit";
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

const hasControlCharacters = (value: string) => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.codePointAt(index) ?? 0;

    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }

  return false;
};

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
    hasControlCharacters(trimmed)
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

  const loaded = await settle(
    async () =>
      await devLoginUsers(
        db,
        DEV_ACCOUNT_ORDER.map((entry) => entry.slug)
      )
  );

  if (!loaded.ok) {
    return null;
  }

  const bySlug = new Map(loaded.value.map((user) => [user.slug, user]));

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

const resolveRequestedRole = (roleParam: string | null) =>
  roleParam === null || roleParam.trim() === ""
    ? null
    : devRoleAlias(roleParam);

const targetForParams = async (
  requestedRole: ReturnType<typeof devRoleAlias>,
  accountParam: string | null
) => {
  if (accountParam !== null && accountParam.trim() !== "") {
    const accountTarget = await resolveAccount(accountParam);

    if (
      accountTarget !== null &&
      requestedRole !== null &&
      accountTarget.role !== requestedRole
    ) {
      return null;
    }

    return accountTarget;
  }

  if (requestedRole === null) {
    return null;
  }

  const entry = DEV_ACCOUNT_ORDER.find(
    (candidate) => candidate.role === requestedRole
  );

  return entry === undefined ? null : await resolveAccount(entry.slug);
};

const establishSession = async (cookies: Cookies, userId: string) => {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  const created = await settle(async () => {
    await createDevSession(db, { expiresAt, token, userId });
  });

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

  return null;
};

export const GET: RequestHandler = async ({ cookies, url }) => {
  if (!devLoginAvailable(dev, ENV.APP_ENV)) {
    return plain(404, "Agent sign-in is not available.");
  }

  const roleParam = url.searchParams.get("role");
  const accountParam = url.searchParams.get("account");
  const requestedRole = resolveRequestedRole(roleParam);

  if (roleParam !== null && roleParam.trim() !== "" && requestedRole === null) {
    return plain(
      400,
      "Unknown role. Use admin, adviser, auditor, company-representative, or student."
    );
  }

  const target = await targetForParams(requestedRole, accountParam);

  if (target === null) {
    if (accountParam === null || accountParam.trim() === "") {
      return plain(
        400,
        "Choose a role or account. Example: /login/agent?role=student&next=/student/postings"
      );
    }

    return plain(
      404,
      "Development account not found. Check the role or account, then run bun run db:seed."
    );
  }

  if (!target.emailVerified) {
    return plain(403, "This development account is not email verified.");
  }

  const sessionFailure = await establishSession(cookies, target.id);

  if (sessionFailure !== null) {
    return sessionFailure;
  }

  return redirect(
    303,
    safeNext(url.searchParams.get("next")) ?? roleHomeFor(target.role)
  );
};
