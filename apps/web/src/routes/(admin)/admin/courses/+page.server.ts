import {
  listCourses,
  listPrograms,
  setProgramHoursTarget,
  setProgramHoursTargetSchema,
  setProgramOjtStart,
  setProgramOjtStartSchema,
  updateCourseHoursSchema,
} from "@catalyst-v2/core/academics";
import type { CourseRow, ProgramRow } from "@catalyst-v2/core/academics";
import { redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import {
  failWith,
  formRecord,
  readOf,
  textOf,
} from "#lib/server/admin-load.server.ts";
import { requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";
import { saveCourseHoursIfChanged } from "#lib/server/ojt/admin-extract.server.ts";

import type { Actions, PageServerLoad } from "./$types";

interface CourseFact {
  code: string;
  defaultHours: number;
  id: string;
  livePlacementCount: number;
  name: string;
  programCode: string;
  programName: string;
}

interface ProgramFact {
  code: string;
  id: string;
  name: string;
  ojtStartYear: number;
  ojtTargetMinutes: number | null;
  sectionCount: number;
  studentCount: number;
}

const courseFactOf = (course: CourseRow) => {
  const fact: CourseFact = {
    code: course.code,
    defaultHours: course.defaultHours,
    id: course.id,
    livePlacementCount: course.livePlacementCount,
    name: course.name,
    programCode: course.programCode,
    programName: course.programName,
  };

  return fact;
};

const programFactOf = (program: ProgramRow) => {
  const fact: ProgramFact = {
    code: program.code,
    id: program.id,
    name: program.name,
    ojtStartYear: program.ojtStartYear,
    ojtTargetMinutes: program.ojtTargetMinutes,
    sectionCount: program.sectionCount,
    studentCount: program.studentCount,
  };

  return fact;
};

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [coursesResult, programsResult] = await Promise.all([
    runServerEffect(listCourses({ actor })),
    runServerEffect(listPrograms({ actor })),
  ]);

  const courses: ReadResult<CourseFact[]> = coursesResult.ok
    ? { ok: true, value: coursesResult.value.map(courseFactOf) }
    : readOf(coursesResult);

  const programs: ReadResult<ProgramFact[]> = programsResult.ok
    ? { ok: true, value: programsResult.value.map(programFactOf) }
    : readOf(programsResult);

  return { courses, programs };
}) satisfies PageServerLoad;

export const actions = {
  courseHours: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const id = textOf(formData, "id");

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(updateCourseHoursSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await saveCourseHoursIfChanged(actor, {
      hours: decoded.value.hours,
      id,
    });

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(
      cookies,
      result.changed ? "Course hours saved." : "Course hours unchanged."
    );

    return redirect(307, "/admin/courses");
  },
  hoursTarget: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(setProgramHoursTargetSchema)(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      setProgramHoursTarget({
        actor,
        id: decoded.value.id,
        minutes: decoded.value.minutes,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Program hours target saved.");

    return redirect(307, "/admin/courses");
  },
  ojtStart: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const id = textOf(formData, "id");

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(setProgramOjtStartSchema)(formRecord(formData))
    );

    if (!decoded.ok) {
      return failWith(decoded.error);
    }

    const result = await runServerEffect(
      setProgramOjtStart({
        actor,
        id,
        ojtStartYear: decoded.value.ojtStartYear,
      })
    );

    if (!result.ok) {
      return failWith(result.error);
    }

    setFlash(cookies, "Program OJT start saved.");

    return redirect(307, "/admin/courses");
  },
} satisfies Actions;
