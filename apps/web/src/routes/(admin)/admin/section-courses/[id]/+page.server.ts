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
import { Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";
import {
  sectionCourseArchiveChanges,
  sectionCourseReassignChanges,
  sectionCourseRestoreChanges,
} from "./edit-changes";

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

    const [beforeResult, advisersResult] = await Promise.all([
      runServerEffect(getSectionCourse({ actor, id: params.id })),
      runServerEffect(listAdvisers({ actor })),
    ]);

    const result = await runServerEffect(
      reassignAdviser({
        actor,
        adviserId: decoded.value.adviserId,
        id: params.id,
        reason: decoded.value.reason ?? "",
      })
    );

    if (!result.ok) {
      return failFor(result.error);
    }

    const changes =
      beforeResult.ok && beforeResult.value !== null && advisersResult.ok
        ? sectionCourseReassignChanges(
            beforeResult.value.adviserName,
            advisersResult.value.find(
              (adviser) => adviser.id === decoded.value.adviserId
            )?.name ?? null
          )
        : [];

    setFlash(
      cookies,
      "Adviser reassigned for this section course. The new adviser now owns it.",
      { changes, title: "Adviser reassigned" }
    );

    return redirect(307, `/admin/section-courses/${result.value.id}`);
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

    const beforeResult = await runServerEffect(
      getSectionCourse({ actor, id: params.id })
    );

    const result = await runServerEffect(
      archiveSectionCourse({
        actor,
        id: params.id,
        reason: decoded.value.reason,
      })
    );

    if (!result.ok) {
      return failFor(result.error);
    }

    const changes =
      beforeResult.ok && beforeResult.value !== null
        ? sectionCourseArchiveChanges(beforeResult.value.archivedAt !== null)
        : [];

    setFlash(
      cookies,
      "Section course archived. It no longer appears in active section courses.",
      { changes, title: "Section course archived" }
    );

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

    const beforeResult = await runServerEffect(
      getSectionCourse({ actor, id: params.id })
    );

    const result = await runServerEffect(
      restoreSectionCourse({
        actor,
        id: params.id,
        reason: decoded.value.reason ?? "Restored by an admin.",
      })
    );

    if (!result.ok) {
      return failFor(result.error);
    }

    const changes =
      beforeResult.ok && beforeResult.value !== null
        ? sectionCourseRestoreChanges(beforeResult.value.archivedAt !== null)
        : [];

    setFlash(
      cookies,
      "Section course restored. It appears in section courses again.",
      { changes, title: "Section course restored" }
    );

    return redirect(307, `/admin/section-courses/${params.id}`);
  },
} satisfies Actions;
