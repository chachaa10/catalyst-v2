import { fail } from "@sveltejs/kit";
import { z } from "zod";

import { reviewBackLink } from "#lib/ojt/review-queue.js";
import type { WarWeekDetail } from "#lib/ojt/views.js";
import {
  getAdviserWar,
  ojtFailureStatus,
  recordWarHours,
  requireOjt,
  returnWar,
} from "#lib/server/ojt/gateway.server.js";
import type { OjtResult } from "#lib/server/ojt/result.server.js";
import { adviserActor } from "@/routes/(adviser)/adviser/adviser-request.server.js";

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

const internalFailure = {
  code: "INTERNAL",
  message: "The request failed. Try again.",
} as const;

const field = (form: FormData, name: string) => {
  const parsed = z.string().safeParse(form.get(name));

  return parsed.success ? parsed.data : "";
};

const warStatusSchema = z.enum([
  "draft",
  "hours_recorded",
  "in_review",
  "none",
  "returned",
]);

const adviserWeek: (
  actor: Parameters<typeof getAdviserWar>[0]["actor"],
  submissionId: string
) => Promise<OjtResult<WarWeekDetail>> = async (actor, submissionId) => {
  const result = await getAdviserWar({ actor, submissionId });

  if ("failure" in result) {
    return result;
  }

  const status = warStatusSchema.safeParse(result.value.status);

  if (!status.success) {
    return {
      failure: {
        code: "INTERNAL",
        message: "The weekly report holds an unknown status.",
      },
      ok: false,
    };
  }

  return { ok: true, value: { ...result.value, status: status.data } };
};

export const load = (async ({ depends, parent, params, url }) => {
  depends("app:adviser");
  const { actor } = await parent();

  return {
    back: reviewBackLink(url.searchParams.get("from"), {
      href: "/adviser/war",
      label: "Back to the queue",
    }),
    scope: {
      assignmentId: actor.assignmentId,
      role: actor.role,
      userId: actor.userId,
    },
    week: requireOjt(await adviserWeek(actor, params.id)),
  };
}) satisfies PageServerLoad;

const scopeOf = async (
  locals: Parameters<typeof adviserActor>[0],
  request: Request
) => {
  const actor = await adviserActor(locals);
  const body = await request.formData();
  const assignment = body.get("assignment");

  if (assignment !== null && assignment !== actor.assignmentId) {
    return { error: "The active role changed. Reopen the report." } as const;
  }

  return { actor, body } as const;
};

export const actions = {
  recordHours: async ({ locals, params, request }) => {
    const scoped = await scopeOf(locals, request);

    if ("error" in scoped) {
      return fail(403, { message: scoped.error });
    }

    const hours = Math.trunc(Number(scoped.body.get("hours") ?? "0"));
    const minutes = Math.trunc(Number(scoped.body.get("minutes") ?? "0"));

    if (
      !Number.isFinite(hours) ||
      !Number.isFinite(minutes) ||
      hours < 0 ||
      minutes < 0 ||
      minutes > 59 ||
      hours * 60 + minutes === 0
    ) {
      return fail(400, {
        message:
          "Enter the total hours and minutes that the signed report shows.",
      });
    }

    const result = await recordWarHours({
      actor: scoped.actor,
      minutes: hours * 60 + minutes,
      submissionId: params.id,
    });

    if ("failure" in result) {
      const parsedFailure = failureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : internalFailure;

      return fail(ojtFailureStatus(failure), {
        message: failure.message,
      });
    }

    return {
      changed: true,
      notice: `Hours recorded: ${hours} h ${minutes} min. The student sees the new total.`,
    };
  },
  returnForCorrection: async ({ locals, params, request }) => {
    const scoped = await scopeOf(locals, request);

    if ("error" in scoped) {
      return fail(403, { message: scoped.error });
    }

    const reason = field(scoped.body, "reason").trim();

    if (reason.length < 10) {
      return fail(400, {
        message:
          "Name the problem in 10 characters or more. The student reads it.",
      });
    }

    const result = await returnWar({
      actor: scoped.actor,
      reason,
      submissionId: params.id,
    });

    if ("failure" in result) {
      const parsedFailure = failureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : internalFailure;

      return fail(ojtFailureStatus(failure), {
        message: failure.message,
      });
    }

    return {
      changed: true,
      notice: "The report is back with the student. Its hours do not count.",
    };
  },
} satisfies Actions;
