import { listAdvisers, listSectionCourses } from "@catalyst-v2/core/academics";
import type {
  AdviserOption,
  SectionCourseListRow,
} from "@catalyst-v2/core/academics";
import { redirect } from "@sveltejs/kit";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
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
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";
import { bulkReassignSectionCourseAdvisers } from "#lib/server/ojt/admin-extract.server.ts";

import type { Actions, PageServerLoad } from "./$types";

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
  termCode: string;
}

const courseFactOf = (course: SectionCourseListRow) => {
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
    termCode: course.termCode,
  };

  return fact;
};

const adviserOptionsOf = (advisers: readonly AdviserOption[]) =>
  advisers.map((adviser) => ({
    label: `${adviser.name} (${adviser.email})`,
    value: adviser.id,
  }));

export const load = (async ({ parent, url }) => {
  const { actor } = await parent();

  const search = paramOf(url, "search");

  const [result, advisersResult] = await Promise.all([
    runServerEffect(listSectionCourses({ actor, search })),
    runServerEffect(listAdvisers({ actor })),
  ]);

  const read: ReadResult<SectionCourseFact[]> = result.ok
    ? { ok: true, value: result.value.map(courseFactOf) }
    : readOf(result);

  const rows = read.ok ? read.value : [];

  const sliced = pageSlice(
    rows,
    pageOf(url.searchParams.get("page")),
    sizeOf(url.searchParams.get("size"))
  );

  return {
    adviserOptions: advisersResult.ok
      ? adviserOptionsOf(advisersResult.value)
      : [],
    page: sliced,
    search,
    sectionCourses: read,
  };
}) satisfies PageServerLoad;

export const actions = {
  bulkReassign: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const result = await bulkReassignSectionCourseAdvisers(actor, {
      adviserId: textOf(formData, "adviserId"),
      ids: allOf(formData, "sectionCourseId"),
      reason: textOf(formData, "reason"),
    });

    if (!result.ok) {
      return failWith(result.error);
    }

    if (!result.changed) {
      setFlash(
        cookies,
        "No adviser changed. The selected courses already use that adviser."
      );

      return redirect(307, "/admin/section-courses");
    }

    const failed = result.value?.failed.length ?? 0;
    const updated = result.value?.updated ?? 0;

    setFlash(
      cookies,
      failed > 0
        ? `${updated} section courses reassigned. ${failed} could not be updated.`
        : `${updated} section courses reassigned.`
    );

    return redirect(307, "/admin/section-courses");
  },
} satisfies Actions;
