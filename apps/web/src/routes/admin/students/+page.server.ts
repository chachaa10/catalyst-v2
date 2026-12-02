import {
  createStudentAccounts,
  listStudents,
} from "@catalyst-v2/core/students";
import { error, fail } from "@sveltejs/kit";

import { fillCounts } from "#lib/feedback/counts.ts";
import { feedback, fill } from "#lib/feedback/register.ts";
import {
  appErrorMessage,
  appErrorStatus,
  requireAdmin,
} from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { takeFlash } from "#lib/server/flash.server.ts";
import { loadCan } from "#lib/server/permission.ts";

import type { Actions, PageServerLoad } from "./$types";
import { sendStudentAccountEmail } from "./mail.server.js";

export const load: PageServerLoad = async ({ cookies, request }) => {
  const { actor } = await requireAdmin(request.headers);
  const result = await runServerEffect(listStudents({ actor }));
  if (!result.ok) {
    error(appErrorStatus(result.error), appErrorMessage(result.error));
  }
  const can = await loadCan(actor);
  return {
    canCreateAccount: can("account", "create"),
    canImport: can("student", "import"),
    flash: takeFlash(cookies),
    rows: result.value,
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
  };
};

export const actions: Actions = {
  /** One action creates the account for each selected row. */
  createAccounts: async ({ request }) => {
    const { actor } = await requireAdmin(request.headers);
    const data = await request.formData();
    const profileIds = data.getAll("profileIds").map(String);
    if (profileIds.length === 0) {
      return {
        announce: "No student selected. No accounts created.",
        batch: null,
        message: null,
        notice: "No student selected. No accounts created.",
        unchanged: true,
      };
    }

    const result = await runServerEffect(
      createStudentAccounts({ actor, profileIds })
    );
    if (!result.ok) {
      const text = fill(feedback.createAccounts.failure, {
        reason: appErrorMessage(result.error),
      });
      return fail(appErrorStatus(result.error), {
        announce: text,
        batch: null,
        message: text,
        notice: null,
      });
    }

    const created = await Promise.all(
      result.value.created.map(async (row) => ({
        email: row.email,
        mailed: await sendStudentAccountEmail({
          email: row.email,
          name: row.name,
          password: row.password,
          studentId: row.studentId,
        }),
        studentId: row.studentId,
      }))
    );
    const batch = {
      created: created.length,
      mailed: created.filter((row) => row.mailed).length,
      rows: created,
      skipped: result.value.skipped.length,
      total: created.length + result.value.skipped.length,
      withoutEmail: result.value.skipped.filter((row) =>
        row.reason.includes("email")
      ).length,
    };
    const counts = [batch.created, batch.total, batch.withoutEmail];
    return {
      announce: fillCounts(feedback.createAccounts.announce, counts),
      batch,
      message: null,
      notice: fillCounts(feedback.createAccounts.success, counts),
      unchanged: false,
    };
  },
};
