import {
  archiveRecordSchema,
  archiveSectionCourse,
  getSectionCourse,
  listAdvisers,
  reassignAdviser,
  reassignAdviserSchema,
  restoreRecordSchema,
  restoreSectionCourse,
} from "@catalyst-v2/core/academics";
import type {
  AdviserOption,
  SectionCourseDetail,
} from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { Effect, Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { decide, field } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const failFor = (cause: unknown) =>
  Schema.isSchemaError(cause)
    ? fail(400, { error: appErrorMessage(cause) })
    : failWith(cause);

interface SectionCourseFact {
  adviserId: string;
  adviserName: string;
  archived: boolean;
  courseCode: string;
  courseName: string;
  id: string;
  programCode: string;
  sectionCode: string;
  sectionId: string;
  studentCount: number;
  students: { name: string; studentId: string }[];
  termCode: string;
}

const courseFactOf = (course: SectionCourseDetail) => {
  const fact: SectionCourseFact = {
    adviserId: course.adviserId,
    adviserName: course.adviserName,
    archived: course.archivedAt !== null,
    courseCode: course.courseCode,
    courseName: course.courseName,
    id: course.id,
    programCode: course.programCode,
    sectionCode: course.sectionCode,
    sectionId: course.sectionId,
    studentCount: course.studentCount,
    students: course.students,
    termCode: course.termCode,
  };

  return fact;
};

const adviserOptionsOf = (advisers: readonly AdviserOption[]) =>
  advisers.map((adviser) => ({
    label: `${adviser.name} (${adviser.email})`,
    value: adviser.id,
  }));

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const [result, advisersResult] = await Promise.all([
    runServerEffect(getSectionCourse({ actor, id: params.id })),
    runServerEffect(listAdvisers({ actor })),
  ]);

  let sectionCourse: ReadResult<SectionCourseFact>;

  if (!result.ok) {
    sectionCourse = readOf(result);
  } else if (result.value === null) {
    sectionCourse = { message: "Section course not found.", ok: false };
  } else {
    sectionCourse = { ok: true, value: courseFactOf(result.value) };
  }

  return {
    adviserOptions: advisersResult.ok
      ? adviserOptionsOf(advisersResult.value)
      : [],
    sectionCourse,
  };
}) satisfies PageServerLoad;

export const actions = {
  reassign: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(reassignAdviserSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return failFor(decoded.error);
    }

    const advisersResult = await runServerEffect(listAdvisers({ actor }));

    const nextAdviserName = advisersResult.ok
      ? (advisersResult.value.find(
          (adviser) => adviser.id === decoded.value.adviserId
        )?.name ?? null)
      : null;

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(getSectionCourse({ actor, id: params.id })),
        changes: (
          before: SectionCourseDetail | null,
          after: { name: string | null; slug: string } | null
        ) =>
          before === null || after === null
            ? []
            : [field("Adviser", before.adviserName, after.name)],
        cookies,
        noChangesText: () =>
          "Adviser reassigned. The new adviser now owns all sections of this program and term, and dependent placements were transferred.",
        text: () =>
          "Adviser reassigned. The new adviser now owns all sections of this program and term, and dependent placements were transferred.",
        title: "Adviser reassigned",
        write: Effect.map(
          reassignAdviser({
            actor,
            adviserId: decoded.value.adviserId,
            id: params.id,
            reason: decoded.value.reason ?? "",
          }),
          (course) => ({ name: nextAdviserName, slug: course.id })
        ),
      })
    );

    if (!outcome.ok) {
      return failFor(outcome.error);
    }

    return redirect(307, `/admin/section-courses/${outcome.value.slug}`);
  },
  archive: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(archiveRecordSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failFor(decoded.error);
    }

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(getSectionCourse({ actor, id: params.id })),
        changes: (before) =>
          before === null || before.archivedAt !== null
            ? []
            : [field("Status", "Active", "Archived")],
        cookies,
        noChangesText: () =>
          "Section course archived. It no longer appears in active section courses.",
        text: () =>
          "Section course archived. It no longer appears in active section courses.",
        title: "Section course archived",
        write: archiveSectionCourse({
          actor,
          id: params.id,
          reason: decoded.value.reason,
        }),
      })
    );

    if (!outcome.ok) {
      return failFor(outcome.error);
    }

    return redirect(307, `/admin/section-courses/${params.id}`);
  },
  restore: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeEffect(restoreRecordSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failFor(decoded.error);
    }

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(getSectionCourse({ actor, id: params.id })),
        changes: (before) =>
          before === null || before.archivedAt === null
            ? []
            : [field("Status", "Archived", "Active")],
        cookies,
        noChangesText: () =>
          "Section course restored. It appears in section courses again.",
        text: () =>
          "Section course restored. It appears in section courses again.",
        title: "Section course restored",
        write: restoreSectionCourse({
          actor,
          id: params.id,
          reason: decoded.value.reason ?? "Restored by an admin.",
        }),
      })
    );

    if (!outcome.ok) {
      return failFor(outcome.error);
    }

    return redirect(307, `/admin/section-courses/${params.id}`);
  },
} satisfies Actions;
