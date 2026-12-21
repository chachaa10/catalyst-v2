import {
  createSectionCourse,
  createSectionCourseSchema,
  listAdvisers,
  listCourses,
  listSections,
} from "@catalyst-v2/core/academics";
import type {
  AdviserOption,
  CourseRow,
  SectionRow,
} from "@catalyst-v2/core/academics";
import { fail, redirect } from "@sveltejs/kit";
import { Schema } from "effect";

import { failWith, formRecord } from "#lib/server/admin-load.server.ts";
import { appErrorMessage, requireAdmin } from "#lib/server/admin.server.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { setFlash } from "#lib/server/flash.server.ts";

import type { Actions, PageServerLoad } from "./$types";

const failFor = (cause: unknown) =>
  Schema.isSchemaError(cause)
    ? fail(400, { error: appErrorMessage(cause) })
    : failWith(cause);

const sectionOptionsOf = (sections: readonly SectionRow[]) =>
  sections.map((section) => ({
    label: `${section.code} · ${section.programName} · ${section.termCode}`,
    value: section.id,
  }));

const courseOptionsOf = (courses: readonly CourseRow[]) => {
  const seen = new Set<string>();

  return courses.flatMap((course) => {
    if (seen.has(course.code)) {
      return [];
    }

    seen.add(course.code);

    return [
      {
        label: `${course.name} (${course.code}) · ${course.programName}`,
        value: course.code,
      },
    ];
  });
};

const adviserOptionsOf = (advisers: readonly AdviserOption[]) =>
  advisers.map((adviser) => ({
    label: `${adviser.name} (${adviser.email})`,
    value: adviser.id,
  }));

export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [sectionsResult, coursesResult, advisersResult] = await Promise.all([
    runServerEffect(
      listSections({ actor, programCode: "", search: "", termCode: "" })
    ),
    runServerEffect(listCourses({ actor })),
    runServerEffect(listAdvisers({ actor })),
  ]);

  return {
    advisers: advisersResult.ok ? adviserOptionsOf(advisersResult.value) : [],
    courses: coursesResult.ok ? courseOptionsOf(coursesResult.value) : [],
    sections: sectionsResult.ok ? sectionOptionsOf(sectionsResult.value) : [],
  };
}) satisfies PageServerLoad;

export const actions = {
  default: async ({ cookies, request }) => {
    const { actor } = await requireAdmin(request.headers);
    const formData = await request.formData();

    const decoded = await runServerEffect(
      Schema.decodeUnknownEffect(createSectionCourseSchema, { errors: "all" })(
        formRecord(formData)
      )
    );

    if (!decoded.ok) {
      return failFor(decoded.error);
    }

    const result = await runServerEffect(
      createSectionCourse({
        actor,
        adviserId: decoded.value.adviserId,
        courseCode: decoded.value.courseCode,
        sectionId: decoded.value.sectionId,
      })
    );

    if (!result.ok) {
      return failFor(result.error);
    }

    setFlash(
      cookies,
      `Section course ${decoded.value.courseCode} created for the selected section.`,
      {
        changes: [`Course: ${decoded.value.courseCode}`],
        title: "Section course created",
      }
    );

    return redirect(307, `/admin/section-courses/${result.value.id}`);
  },
} satisfies Actions;
