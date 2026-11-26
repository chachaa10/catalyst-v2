import { fail } from "@sveltejs/kit";

import { actorForRequest } from "#lib/server/ojt/actor.server.js";
import {
  listAdviserSectionCourses,
  listAdviserTemplates,
  publishSectionTemplate,
} from "#lib/server/ojt/adviser.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";

import type { Actions, PageServerLoad } from "./$types";

/** ADV-WF-004. The adviser publishes one version of one school form. */
export const load = (async ({ parent }) => {
  const { actor } = await parent();

  const [templates, sections] = await Promise.all([
    listAdviserTemplates({ actor }),
    listAdviserSectionCourses({ actor }),
  ]);

  return {
    sections: sections.ok ? sections.value : [],
    templates,
  };
}) satisfies PageServerLoad;

export const actions = {
  publish: async ({ locals, request }) => {
    const actor = await actorForRequest(locals.session, "adviser");
    const body = await request.formData();

    const kind = String(body.get("kind") ?? "");
    const sectionCourseId = String(body.get("sectionCourseId") ?? "");
    const instructions = String(body.get("instructions") ?? "").trim();

    if (sectionCourseId.length === 0) {
      return fail(400, { message: "Choose the section course." });
    }
    if (kind.length === 0) {
      return fail(400, { message: "Choose the school form." });
    }
    if (instructions.length < 10) {
      return fail(400, {
        message: "Write the instructions with 10 characters or more.",
      });
    }

    const upload = await readPdfFrom(body, "file");
    if (!upload.ok) {
      return fail(400, { message: upload.message });
    }

    const result = await publishSectionTemplate({
      actor,
      file: upload.file,
      instructions,
      kind,
      sectionCourseId,
    });

    if (!result.ok) {
      return fail(ojtFailureStatus(result.failure), {
        message: result.failure.message,
      });
    }

    return {
      notice:
        "The new version is live for the section course. The earlier version retires.",
    };
  },
} satisfies Actions;
