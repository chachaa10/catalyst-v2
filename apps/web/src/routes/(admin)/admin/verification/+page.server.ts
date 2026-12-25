import {
  adminVerificationAssignments,
  listCases,
  updateVerification,
} from "@catalyst-v2/core/verification";
import { fail, redirect } from "@sveltejs/kit";

import {
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
  textOf,
} from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const verificationStatuses = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "closed_unapproved",
] as const;

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");
  const statusParameter = paramOf(url, "status");

  const statusValue = verificationStatuses.find(
    (value) => value === statusParameter
  );

  const status = statusValue ?? "";

  const input: Parameters<typeof listCases>[0] = { actor, search };

  if (statusValue !== undefined) {
    input.status = statusValue;
  }

  const [result, assignments] = await Promise.all([
    runServerEffect(listCases(input)),
    runServerEffect(adminVerificationAssignments({ actor, search })),
  ]);

  const rows = result.ok ? result.value : [];

  const sliced = pageSlice(
    rows,
    pageOf(url.searchParams.get("page")),
    sizeOf(url.searchParams.get("size"))
  );

  return {
    assignments: readOf(assignments),
    cases: readOf(result),
    page: sliced,
    search,
    status,
  };
}) satisfies PageServerLoad;

export const actions = {
  reassignRequest: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();
    const reference = textOf(formData, "reference");
    const target = textOf(formData, "company_manager_id");

    if (reference === "" || target === "") {
      return fail(400, { error: "Choose a Company Auditor for this request." });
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
