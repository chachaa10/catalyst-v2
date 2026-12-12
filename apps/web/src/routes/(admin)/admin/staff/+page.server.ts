import {
  deactivateAccount,
  deactivateAccountSchema,
  listStaffAccounts,
  reactivateAccount,
} from "@catalyst-v2/core/identity";
import type { StaffAccount } from "@catalyst-v2/core/identity";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import {
  failWith,
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
  textOf,
} from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import type { ServerEffectResult } from "#lib/server/effect-result.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface StaffFact {
  deactivatedAt: string | null;
  email: string;
  id: string;
  name: string;
  role: StaffAccount["role"];
  scopeId: string | null;
  scopeType: StaffAccount["scopeType"];
  state: StaffAccount["state"];
}

interface StaffPage {
  page: number;
  pageCount: number;
  rows: StaffFact[];
  search: string;
  total: number;
}

const factOf = (row: StaffAccount) => {
  const fact: StaffFact = {
    deactivatedAt: row.deactivatedAt?.toISOString() ?? null,
    email: row.email,
    id: row.id,
    name: row.name,
    role: row.role,
    scopeId: row.scopeId,
    scopeType: row.scopeType,
    state: row.state,
  };

  return fact;
};

const matchesSearch = (row: StaffFact, search: string) => {
  const query = search.trim().toLowerCase();

  if (query === "") {
    return true;
  }

  return [row.name, row.email, row.role, row.state].some((field) =>
    field.toLowerCase().includes(query)
  );
};

const isException = (row: StaffFact) =>
  row.state === "deactivated" &&
  (row.role === "adviser" || row.role === "company_manager");

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");
  const page = pageOf(url.searchParams.get("page"));
  const size = sizeOf(url.searchParams.get("size"));

  const result = await runServerEffect(listStaffAccounts({ actor }));

  const facts = result.ok ? result.value.map(factOf) : [];

  const exceptions = facts.filter(isException);

  const filtered = facts.filter((row) => matchesSearch(row, search));

  const sliced = pageSlice(filtered, page, size);

  const mapped: ServerEffectResult<StaffPage> = result.ok
    ? { ok: true, value: { ...sliced, search } }
    : result;

  return {
    currentUserId: actor.userId,
    exceptions,
    search,
    staff: readOf(mapped),
  };
}) satisfies PageServerLoad;

export const actions = {
  deactivate: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeEffect(deactivateAccountSchema)({
        reason: textOf(formData, "reason"),
        userId: textOf(formData, "userId"),
      })
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      deactivateAccount({
        actor,
        reason: decoded.value.reason,
        userId: decoded.value.userId,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Staff account deactivated.");

    return redirect(307, "/admin/staff");
  },
  reactivate: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const userId = textOf(formData, "userId");

    if (!userId) {
      return fail(400, { error: "No staff account was selected." });
    }

    const result = await runServerEffect(reactivateAccount({ actor, userId }));

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Staff account reactivated.");

    return redirect(307, "/admin/staff#access-exceptions");
  },
} satisfies Actions;
