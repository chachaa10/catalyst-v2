import {
  adminVerificationAssignments,
  updateVerification,
} from "@catalyst-v2/core/verification";
import { fail, redirect } from "@sveltejs/kit";

import { paramOf, readOf, textOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();
  const search = paramOf(url, "search");

  const deferred = (async () => {
    const assignments = await runServerEffect(
      adminVerificationAssignments({ actor, search })
    );

    return { assignments: readOf(assignments) };
  })();

  return {
    search,
    deferred,
  };
}) satisfies PageServerLoad;

export const actions = {
  reassignRequest: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const reference = textOf(formData, "reference");
    const target = textOf(formData, "company_manager_id");

    if (reference === "" || target === "") {
      return fail(400, {
        error: "Choose a Company Auditor for this request.",
        fieldErrors: {
          company_manager_id: "Choose a Company Auditor for this request.",
        },
      });
    }

    const assignments = await runServerEffect(
      adminVerificationAssignments({ actor })
    );

    if (!assignments.ok) {
      return fail(500, {
        error: "Could not load the verification assignments.",
      });
    }

    const row = assignments.value.requests.find(
      (candidate) => candidate.reference === reference
    );

    const next = assignments.value.auditors.find(
      (auditor) => auditor.id === target
    );

    if (!row || !next) {
      return fail(409, {
        error: "This request is no longer available to reassign.",
      });
    }

    const result = await runServerEffect(
      updateVerification(actor, {
        action: "reassign",
        reference,
        target,
      })
    );

    if (!result.ok) {
      return fail(500, { error: "Could not reassign this request." });
    }

    if (!result.value) {
      return fail(409, {
        error: "This request is no longer available to reassign.",
      });
    }

    setFlash(cookies, `${row.companyName} reassigned to ${next.name}.`, {
      changes: [
        `Assigned Auditor: ${row.assignedAuditorName ?? "Unassigned"} → ${next.name}`,
      ],
      title: "Verification request reassigned",
    });

    return redirect(307, "/admin/verification#verification-assignments");
  },
} satisfies Actions;
