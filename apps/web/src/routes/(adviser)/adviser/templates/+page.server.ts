import { fail } from "@sveltejs/kit";

import {
  listAdviserSectionCourses,
  listAdviserTemplates,
  publishSectionTemplate,
} from "#lib/server/ojt/adviser.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import { adviserActor } from "../adviser-request.server.js";
import { fieldErrorsOf, templatePublishSchema } from "../adviser-schemas.js";
import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-004. The adviser publishes one version of one school form. */
export const load = (async ({ depends, parent }) => {
  depends("app:adviser");
  const { actor } = await parent();

  const [templates, sections] = await Promise.all([
    listAdviserTemplates({ actor }),
    listAdviserSectionCourses({ actor }),
  ]);

  return {
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    sections: sections.ok ? sections.value : [],
    templates,
  };
}) satisfies PageServerLoad;

export const actions = {
  publish: async ({ locals, request }) => {
    const actor = await adviserActor(locals);
    const body = await request.formData();
    const assignment = body.get("assignment");
    if (assignment !== null && assignment !== actor.assignmentId) {
      return fail(403, {
        message: "The active role changed. Reopen School forms.",
      });
    }
    const parsed = templatePublishSchema.safeParse({
      assignment: String(body.get("assignment") ?? ""),
      instructions: String(body.get("instructions") ?? ""),
      kind: String(body.get("kind") ?? ""),
      sectionCourseId: String(body.get("sectionCourseId") ?? ""),
    });
    if (!parsed.success) {
      return fail(400, {
        fieldErrors: fieldErrorsOf(parsed),
        message: parsed.error.issues[0]?.message ?? "Check the form details.",
      });
    }

    const upload = await readPdfFrom(body, "file");
    if (!upload.ok) {
      return fail(400, { message: upload.message });
    }

    const result = await publishSectionTemplate({
      actor,
      file: upload.file,
      instructions: parsed.data.instructions,
      kind: parsed.data.kind,
      sectionCourseId: parsed.data.sectionCourseId,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      changed: true,
      notice:
        "The new version is live for the section course. The earlier version retires.",
    };
  },
} satisfies Actions;
