import { fail } from "@sveltejs/kit";
import { z } from "zod";

import {
  listAdviserSectionCourses,
  listAdviserTemplates,
  publishSectionTemplate,
} from "#lib/server/ojt/adviser.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import type { OjtFailure } from "#lib/server/ojt/result.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";
import { adviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";
import {
  fieldErrorsOf,
  templatePublishSchema,
} from "@/routes/(adviser)/adviser/adviser-schemas.js";

import type { Actions, PageServerLoad } from "./$types";

const failureSchema = z.object({
  code: z.enum([
    "UNAVAILABLE",
    "VALIDATION",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "DATABASE",
    "INTERNAL",
  ]),
  message: z.string(),
});

const fallbackFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} satisfies OjtFailure;

const isTextField = (value: unknown): value is string =>
  typeof value === "string";

const text = (body: FormData, name: string) => {
  const value = body.get(name);

  return isTextField(value) ? value : "";
};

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
      assignment: text(body, "assignment"),
      instructions: text(body, "instructions"),
      kind: text(body, "kind"),
      sectionCourseId: text(body, "sectionCourseId"),
    });

    if (!parsed.success) {
      return fail(400, {
        fieldErrors: fieldErrorsOf(parsed),
        message: parsed.error.issues[0]?.message ?? "Check the form details.",
      });
    }

    const upload = await readPdfFrom(body, "file");

    if (!upload.ok || upload.file === undefined) {
      return fail(400, { message: upload.message });
    }

    const result = await publishSectionTemplate({
      actor,
      file: upload.file,
      instructions: parsed.data.instructions,
      kind: parsed.data.kind,
      sectionCourseId: parsed.data.sectionCourseId,
    });

    if ("failure" in result) {
      const parsedFailure = failureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), { message: failure.message });
    }

    return {
      changed: true,
      notice:
        "The new version is live for the section course. The earlier version retires.",
    };
  },
} satisfies Actions;
