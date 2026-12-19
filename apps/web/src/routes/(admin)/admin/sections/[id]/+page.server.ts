import {
  archiveRecordSchema,
  archiveSection,
  getSection,
  restoreRecordSchema,
  restoreSection,
  updateSection,
  updateSectionSchema,
} from "@catalyst-v2/core/academics";
import type {
  SectionCourseRow,
  SectionDetail,
} from "@catalyst-v2/core/academics";
import { redirect } from "@sveltejs/kit";
import { Effect, Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import { failWith, formRecord, readOf } from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { decide, field, setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface SectionCourseFact {
  adviserId: string;
  adviserName: string;
  archived: boolean;
  courseCode: string;
  courseName: string;
  id: string;
  sectionCode: string;
  sectionId: string;
  studentCount: number;
}

interface RosterFact {
  name: string;
  studentId: string;
}

interface SectionFact {
  archived: boolean;
  code: string;
  courseCount: number;
  courses: SectionCourseFact[];
  id: string;
  programCode: string;
  programName: string;
  students: RosterFact[];
  studentCount: number;
  termCode: string;
  termId: string;
}

const courseFactOf = (course: SectionCourseRow) => {
  const fact: SectionCourseFact = {
    adviserId: course.adviserId,
    adviserName: course.adviserName,
    archived: course.archivedAt !== null,
    courseCode: course.courseCode,
    courseName: course.courseName,
    id: course.id,
    sectionCode: course.sectionCode,
    sectionId: course.sectionId,
    studentCount: course.studentCount,
  };

  return fact;
};

const sectionFactOf = (section: SectionDetail) => {
  const fact: SectionFact = {
    archived: section.archivedAt !== null,
    code: section.code,
    courseCount: section.courseCount,
    courses: section.courses.map(courseFactOf),
    id: section.id,
    programCode: section.programCode,
    programName: section.programName,
    students: section.students,
    studentCount: section.studentCount,
    termCode: section.termCode,
    termId: section.termId,
  };

  return fact;
};

export const load = (async ({ parent, params }) => {
  const { actor } = await parent();

  const result = await runServerEffect(getSection({ actor, id: params.id }));

  let section: ReadResult<SectionFact>;

  if (!result.ok) {
    section = readOf(result);
  } else if (result.value === null) {
    section = { message: "Section not found.", ok: false };
  } else {
    section = { ok: true, value: sectionFactOf(result.value) };
  }

  return { section };
}) satisfies PageServerLoad;

export const actions = {
  update: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(updateSectionSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const outcome = await runServerEffect(
      decide({
        before: Effect.option(getSection({ actor, id: params.id })),
        changes: (before, after) =>
          before === null ? [] : [field("Code", before.code, after.code)],
        cookies,
        noChangesText: (after) =>
          `Section ${after.code} saved with no changes.`,
        text: (after) =>
          `Section ${after.code} updated in ${after.programName} (${after.programCode}) for term ${after.termCode}.`,
        title: "Section updated",
        write: updateSection({
          actor,
          code: decoded.value.code,
          id: params.id,
        }),
      })
    );

    if (!outcome.ok) {
      return failWith(outcome.error);
    }

    return redirect(307, `/admin/sections/${params.id}`);
  },
  archive: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(archiveRecordSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      archiveSection({ actor, id: params.id, reason: decoded.value.reason })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      `Section ${result.value.code} archived. It no longer appears in active sections.`,
      { title: "Section archived" }
    );

    return redirect(307, `/admin/sections/${params.id}`);
  },
  restore: async ({ cookies, params, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeEffect(restoreRecordSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      restoreSection({
        actor,
        id: params.id,
        reason: decoded.value.reason ?? "Restored by an admin.",
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      `Section ${result.value.code} restored. It appears in sections again.`,
      { title: "Section restored" }
    );

    return redirect(307, `/admin/sections/${params.id}`);
  },
} satisfies Actions;
