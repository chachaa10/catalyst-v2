import {
  listCourses,
  listPrograms,
  setProgramOjtStart,
  setProgramOjtStartSchema,
  updateCourseHoursSchema,
} from "@catalyst-v2/core/academics";
import type { CourseRow, ProgramRow } from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import type { ReadResult } from "#lib/server/admin-load.server.ts";
import {
  failWith,
  formRecord,
  readOf,
  textOf,
} from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";
import { saveCourseHoursIfChanged } from "#lib/server/ojt/admin-extract.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const failFor = (cause: unknown) =>
  Schema.isSchemaError(cause)
    ? fail(400, { error: appErrorMessage(cause) })
    : failWith(cause);

interface CourseFact {
  id: string;
  livePlacementCount: number | null;
  name: string;
  ojtStartYear: number | null;
  requiredHours: number | null;
  sectionCount: number | null;
  studentCount: number | null;
}

const joinCourses = (
  courses: readonly CourseRow[],
  programs: readonly ProgramRow[]
) => {
  const courseById = new Map(courses.map((course) => [course.id, course]));
  const programById = new Map(programs.map((program) => [program.id, program]));

  const ids = [
    ...new Set([...courseById.keys(), ...programById.keys()]),
  ].toSorted((left, right) => left.localeCompare(right));

  return ids.map((id) => {
    const course = courseById.get(id);
    const program = programById.get(id);

    const ojtTargetMinutes = program?.ojtTargetMinutes ?? null;

    const requiredHours =
      course?.defaultHours ??
      (ojtTargetMinutes === null ? null : ojtTargetMinutes / 60);

    const fact: CourseFact = {
      id,
      livePlacementCount: course?.livePlacementCount ?? null,
      name: program?.name ?? course?.programName ?? id,
      ojtStartYear: program?.ojtStartYear ?? null,
      requiredHours,
      sectionCount: program?.sectionCount ?? null,
      studentCount: program?.studentCount ?? null,
    };

    return fact;
  });
};

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [coursesResult, programsResult] = await Promise.all([
    runServerEffect(listCourses({ actor })),
    runServerEffect(listPrograms({ actor })),
  ]);

  const coursesRead = readOf(coursesResult);
  const programsRead = readOf(programsResult);

  if (!coursesRead.ok) {
    const courses: ReadResult<CourseFact[]> = {
      message: coursesRead.message,
      ok: false,
    };

    return { courses };
  }

  if (!programsRead.ok) {
    const courses: ReadResult<CourseFact[]> = {
      message: programsRead.message,
      ok: false,
    };

    return { courses };
  }

  const courses: ReadResult<CourseFact[]> = {
    ok: true,
    value: joinCourses(coursesRead.value, programsRead.value),
  };

  return { courses };
}) satisfies PageServerLoad;

export const actions = {
  courseSettings: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const id = textOf(formData, "id");

    const decodedHours = await runServerEffect(
      Schema.decodeUnknownEffect(updateCourseHoursSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decodedHours.ok) {
      return failFor(decodedHours.error);
    }

    const decodedYear = await runServerEffect(
      Schema.decodeUnknownEffect(setProgramOjtStartSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decodedYear.ok) {
      return failFor(decodedYear.error);
    }

    const programsBefore = await runServerEffect(listPrograms({ actor }));

    const yearBefore = programsBefore.ok
      ? (programsBefore.value.find((program) => program.id === id)
          ?.ojtStartYear ?? null)
      : null;

    const hoursResult = await saveCourseHoursIfChanged(actor, {
      hours: decodedHours.value.hours,
      id,
    });

    if (!hoursResult.ok) {
      return failFor(hoursResult.error);
    }

    const yearResult = await runServerEffect(
      setProgramOjtStart({
        actor,
        id,
        ojtStartYear: decodedYear.value.ojtStartYear,
      })
    );

    if (!yearResult.ok) {
      return failFor(yearResult.error);
    }

    const changes: string[] = [];

    if (hoursResult.changed) {
      changes.push(`Required hours: ${decodedHours.value.hours}`);
    }

    if (yearBefore !== decodedYear.value.ojtStartYear) {
      changes.push(
        yearBefore === null
          ? `OJT start year: ${decodedYear.value.ojtStartYear}`
          : `OJT start year: ${yearBefore} → ${decodedYear.value.ojtStartYear}`
      );
    }

    if (changes.length === 0) {
      setFlash(cookies, "Course settings unchanged. No values changed.", {
        title: "Course settings saved",
      });
    } else {
      setFlash(
        cookies,
        `Course settings saved. Required hours are now ${decodedHours.value.hours} and the OJT start year is now ${decodedYear.value.ojtStartYear}.`,
        {
          changes,
          title: "Course settings saved",
        }
      );
    }

    return redirect(303, "/admin/courses");
  },
} satisfies Actions;
