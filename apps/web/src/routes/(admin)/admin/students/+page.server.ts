import { listStudents } from "@catalyst-v2/core/students";
import type { StudentRow } from "@catalyst-v2/core/students";
import { fail, redirect } from "@sveltejs/kit";

import { sendMail } from "#lib/mail.server.ts";
import {
  allOf,
  failWith,
  pageOf,
  pageSlice,
  paramOf,
  readOf,
  sizeOf,
} from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import type { ServerEffectResult } from "#lib/server/effect-result.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";
import { createStudentAccountsWithMail } from "#lib/server/ojt/admin-extract.server.ts";
import { settle } from "#lib/settle.ts";

import type { Actions, PageServerLoad } from "./$types";
import { studentBatchSummary } from "./student-batch-summary.ts";

interface StudentsPage {
  page: number;
  pageCount: number;
  rows: StudentRow[];
  search: string;
  size: number;
  total: number;
}

const studentMailer = async (input: {
  email: string;
  name: string;
  password: string;
  studentId: string;
}) => {
  const sent = await settle(
    async () =>
      await sendMail({
        subject: "Your Catalyst account",
        text: [
          `Hello ${input.name},`,
          "",
          "Your Catalyst student account is ready.",
          `Student ID: ${input.studentId}`,
          `Email: ${input.email}`,
          `Temporary password: ${input.password}`,
          "",
          "Sign in and change your password.",
        ].join("\n"),
        to: input.email,
      })
  );

  return sent.ok;
};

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

  const result = await runServerEffect(listStudents({ actor }));

  const filtered = result.ok
    ? result.value.filter((row) => matchesSearch(row, search))
    : [];

  const sliced = pageSlice(filtered, page, size);

  const mapped: ServerEffectResult<StudentsPage> = result.ok
    ? { ok: true, value: { ...sliced, search } }
    : result;

  return { search, students: readOf(mapped) };
}) satisfies PageServerLoad;

export const actions = {
  createAccounts: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);

    const formData = await request.formData();

    const profileIds = allOf(formData, "profileId");

    if (profileIds.length === 0) {
      return fail(400, { error: "Select at least one student." });
    }

    const result = await createStudentAccountsWithMail(
      actor,
      profileIds,
      studentMailer
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    if (result.unchanged || result.batch === null) {
      setFlash(cookies, "No student was selected.", {
        title: "No student selected",
        tone: "warning",
      });

      return redirect(307, "/admin/students");
    }

    setFlash(cookies, studentBatchSummary(result.batch), {
      surface: "alert",
      title: "Student accounts processed",
      tone: result.batch.skipped > 0 ? "warning" : "success",
    });

    return redirect(307, "/admin/students");
  },
} satisfies Actions;
