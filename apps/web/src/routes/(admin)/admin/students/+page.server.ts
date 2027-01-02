import {
  missingGraduationDates,
  verifyGraduationDate,
  listStudents,
} from "@catalyst-v2/core/students";
import type { StudentRow } from "@catalyst-v2/core/students";
import { fail, redirect } from "@sveltejs/kit";

import type { RosterStudentsPage as StudentsPage } from "#lib/features/users/roster-presentation.ts";
import {
  allOf,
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
import { createStudentAccountsWithMail } from "#lib/server/ojt/admin-extract.server.ts";

import type { Actions, PageServerLoad } from "./$types";
import { studentBatchSummary } from "./student-batch-summary.ts";

const matchesSearch = (row: StudentRow, search: string) => {
  const query = search.trim().toLowerCase();

  const fields = [
    row.name,
    row.studentId,
    row.email,
    row.programCode,
    row.sectionCode,
    row.sectionCourse,
  ];

  return fields.some((field) => field.toLowerCase().includes(query));
};

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");
  const page = pageOf(url.searchParams.get("page"));
  const size = sizeOf(url.searchParams.get("size"));

  const deferred = (async () => {
    const result = await runServerEffect(listStudents({ actor }));

    const filtered = result.ok
      ? result.value.filter((row) => matchesSearch(row, search))
      : [];

    const sliced = pageSlice(filtered, page, size);

    const mapped: ServerEffectResult<StudentsPage> = result.ok
      ? { ok: true, value: { ...sliced, search } }
      : result;

    const dates = await runServerEffect(missingGraduationDates(actor));

    return {
      missing: dates.ok ? dates.value : null,
      students: readOf(mapped),
    };
  })();

  return { search, deferred };
}) satisfies PageServerLoad;

export const actions = {
  verifyDate: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const form = await request.formData();
    const date = textOf(form, "date");

    const result = await runServerEffect(
      verifyGraduationDate({
        actor,
        date,
        slug: textOf(form, "enrollment"),
        verified: form.get("verified") === "yes",
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      `${result.value} · Official graduation date changed from missing to ${date}.`,
      { title: "Graduation date verified" }
    );

    return redirect(303, "/admin/students");
  },
  createAccounts: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const profileIds = allOf(formData, "profileId");

    if (profileIds.length === 0) {
      return fail(400, { error: "Select at least one student." });
    }

    const release = textOf(formData, "releaseAt");
    const releaseAt = release === "" ? undefined : new Date(`${release}+08:00`);

    if (
      releaseAt !== undefined &&
      (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(release) ||
        !Number.isFinite(releaseAt.getTime()) ||
        releaseAt.getTime() <= Date.now())
    ) {
      return fail(400, {
        error:
          "Choose a future release time in Philippine time or leave it blank to send now.",
      });
    }

    const result = await createStudentAccountsWithMail(
      actor,
      profileIds,
      releaseAt
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    if (result.unchanged || result.batch === null) {
      setFlash(cookies, "No student was selected.", {
        title: "No student selected",
        tone: "warning",
      });

      return redirect(303, "/admin/students");
    }

    setFlash(
      cookies,
      releaseAt === undefined
        ? studentBatchSummary(result.batch)
        : `${result.batch.created} invitations queued for release after ${
            release
          } (Philippine time). ${result.batch.skipped} skipped.`,
      {
        surface: "alert",
        title: "Student accounts processed",
        tone: result.batch.skipped > 0 ? "warning" : "success",
      }
    );

    return redirect(307, "/admin/students");
  },
} satisfies Actions;
