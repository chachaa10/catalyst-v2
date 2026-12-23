import type { VerificationCaseDetail } from "@catalyst-v2/core/verification";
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
import { Effect, Schema } from "effect";

import { formatStatus } from "#lib/admin/format.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { decide, field } from "#lib/server/flash.server.ts";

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
      Schema.decodeUnknownEffect(assignCaseSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return fail(400, { error: appErrorMessage(decoded.error) });
    }

    const managersResult = await runServerEffect(
      listCompanyManagers({ actor })
    );

    const nextManagerName = managersResult.ok
      ? (managersResult.value.find(
          (manager) => manager.id === decoded.value.company_managerId
        )?.name ?? null)
      : null;

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(getCase({ actor, caseId: decoded.value.caseId })),
        changes: (before: VerificationCaseDetail, after: string | null) =>
          after === null
            ? []
            : [field("Company Auditor", before.company_managerName, after)],
        cookies,
        noChangesText: () =>
          "Company Auditor assigned to this case. The manager now owns the case.",
        text: () =>
          "Company Auditor assigned to this case. The manager now owns the case.",
        title: "Case assigned",
        write: Effect.as(
          assignCase({
            actor,
            caseId: decoded.value.caseId,
            company_managerId: decoded.value.company_managerId,
          }),
          nextManagerName
        ),
      })
    );

    if (!outcome.ok) {
      return failWith(outcome.error);
    }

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

    const managersResult = await runServerEffect(
      listCompanyManagers({ actor })
    );

    const nextManagerName = managersResult.ok
      ? (managersResult.value.find(
          (manager) => manager.id === decoded.value.company_managerId
        )?.name ?? null)
      : null;

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(getCase({ actor, caseId: decoded.value.caseId })),
        changes: (before: VerificationCaseDetail, after: string | null) =>
          after === null
            ? []
            : [field("Company Auditor", before.company_managerName, after)],
        cookies,
        noChangesText: () =>
          "Company Auditor reassigned for this case. The new manager now owns the case.",
        text: () =>
          "Company Auditor reassigned for this case. The new manager now owns the case.",
        title: "Case reassigned",
        write: Effect.as(
          reassignCase({
            actor,
            caseId: decoded.value.caseId,
            company_managerId: decoded.value.company_managerId,
            reason: decoded.value.reason,
          }),
          nextManagerName
        ),
      })
    );

    if (!outcome.ok) {
      return failWith(outcome.error);
    }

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

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(getCase({ actor, caseId: decoded.value.caseId })),
        changes: (before, after) =>
          before.status === null ||
          before.status === undefined ||
          after.status === null ||
          after.status === undefined
            ? []
            : [
                field(
                  "Status",
                  formatStatus(before.status),
                  formatStatus(after.status)
                ),
              ],
        cookies,
        noChangesText: () => "Case reopened. Work on this case can continue.",
        text: () => "Case reopened. Work on this case can continue.",
        title: "Case reopened",
        write: reopenCase({
          actor,
          caseId: decoded.value.caseId,
          reason: decoded.value.reason,
        }),
      })
    );

    if (!outcome.ok) {
      return failWith(outcome.error);
    }

    return redirect(307, `/admin/verification/${decoded.value.caseId}`);
  },
} satisfies Actions;
