import {
  assignCase,
  assignCaseSchema,
  getCase,
  listCompanyManagers,
  reassignCase,
  reassignCaseSchema,
  reopenCase,
  reopenCaseSchema,
} from "@catalyst-v2/core/verification";
import { redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const [caseResult, managersResult] = await Promise.all([
    runServerEffect(getCase({ actor, caseId: params.id })),
    runServerEffect(listCompanyManagers({ actor })),
  ]);

  return {
    managers: readOf(managersResult),
    verificationCase: readOf(caseResult),
  };
}) satisfies PageServerLoad;

export const actions = {
  assign: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(assignCaseSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      assignCase({
        actor,
        caseId: decoded.value.caseId,
        company_managerId: decoded.value.company_managerId,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Case assigned.");

    return redirect(307, `/admin/verification/${decoded.value.caseId}`);
  },
  reassign: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reassignCaseSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      reassignCase({
        actor,
        caseId: decoded.value.caseId,
        company_managerId: decoded.value.company_managerId,
        reason: decoded.value.reason,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Case reassigned.");

    return redirect(307, `/admin/verification/${decoded.value.caseId}`);
  },
  reopen: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reopenCaseSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      reopenCase({
        actor,
        caseId: decoded.value.caseId,
        reason: decoded.value.reason,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Case reopened.");

    return redirect(307, `/admin/verification/${decoded.value.caseId}`);
  },
} satisfies Actions;
