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
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";
import {
  verificationAssignChanges,
  verificationReassignChanges,
  verificationReopenChanges,
} from "./edit-changes";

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
      Schema.decodeUnknownEffect(assignCaseSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const [beforeResult, managersResult] = await Promise.all([
      runServerEffect(getCase({ actor, caseId: decoded.value.caseId })),
      runServerEffect(listCompanyManagers({ actor })),
    ]);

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

    const changes =
      beforeResult.ok && beforeResult.value !== null && managersResult.ok
        ? verificationAssignChanges(
            beforeResult.value.company_managerName,
            managersResult.value.find(
              (manager) => manager.id === decoded.value.company_managerId
            )?.name ?? null
          )
        : [];

    setFlash(
      cookies,
      "Company manager assigned to this case. The manager now owns the case.",
      { changes, title: "Case assigned" }
    );

    return redirect(307, `/admin/verification/${decoded.value.caseId}`);
  },
  reassign: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reassignCaseSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const [beforeResult, managersResult] = await Promise.all([
      runServerEffect(getCase({ actor, caseId: decoded.value.caseId })),
      runServerEffect(listCompanyManagers({ actor })),
    ]);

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

    const changes =
      beforeResult.ok && beforeResult.value !== null && managersResult.ok
        ? verificationReassignChanges(
            beforeResult.value.company_managerName,
            managersResult.value.find(
              (manager) => manager.id === decoded.value.company_managerId
            )?.name ?? null
          )
        : [];

    setFlash(
      cookies,
      "Company manager reassigned for this case. The new manager now owns the case.",
      { changes, title: "Case reassigned" }
    );

    return redirect(307, `/admin/verification/${decoded.value.caseId}`);
  },
  reopen: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reopenCaseSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const beforeResult = await runServerEffect(
      getCase({ actor, caseId: decoded.value.caseId })
    );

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

    const changes =
      beforeResult.ok && beforeResult.value !== null
        ? verificationReopenChanges(
            beforeResult.value.status,
            result.value.status
          )
        : [];

    setFlash(cookies, "Case reopened. Work on this case can continue.", {
      changes,
      title: "Case reopened",
    });

    return redirect(307, `/admin/verification/${decoded.value.caseId}`);
  },
} satisfies Actions;
