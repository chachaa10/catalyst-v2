import {
  confirmInterviewAttendance,
  confirmInterviewSchema,
  requestInterviewReschedule,
  requestInterviewRescheduleSchema,
  withdrawApplication,
  withdrawApplicationSchema,
} from "@catalyst-v2/core/applications";
import { fail, redirect } from "@sveltejs/kit";
import type { RequestEvent } from "@sveltejs/kit";
import { Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { setStudentFlash } from "#lib/server/flash.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

const labels = {
  applicationId: "application",
  reason: "reason",
} as const;

const formText = (formData: FormData, key: string, fallback = "") => {
  const value = formData.get(key);

  return value instanceof File || value === null ? fallback : value;
};

type ActionInput = Pick<
  RequestEvent,
  "cookies" | "locals" | "params" | "request"
>;

const decodeWith = async <A, E>(
  schema: Schema.Codec<A, E>,
  candidate: E,
  fieldLabels: Record<string, string> = labels
) => {
  const result = await runServerEffect(
    Schema.decodeEffect(schema, { errors: "all" })(candidate)
  );

  if (!result.ok) {
    const failure = diagnose(result.error, fieldLabels);

    return {
      ok: false as const,
      response: fail(failure.status ?? 400, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
        values: candidate,
      }),
    };
  }

  return { ok: true as const, value: result.value };
};

const failureResponse = <Values>(cause: unknown, values: Values) => {
  const failure = diagnose(cause, labels);

  return fail(failure.status ?? 400, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    values,
  });
};

const applicationIdOf = (
  params: { application?: string | undefined },
  formData: FormData
) =>
  params.application !== undefined && params.application.length > 0
    ? params.application
    : formText(formData, "applicationId");

export const withdrawApplicationAction = async ({
  cookies,
  locals,
  params,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();
  const applicationId = applicationIdOf(params, formData);

  const candidate = {
    applicationId,
    reason: formText(formData, "reason"),
  };

  const decoded = await decodeWith(withdrawApplicationSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    withdrawApplication({
      actor,
      applicationId: decoded.value.applicationId,
      reason: decoded.value.reason ?? null,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(
    cookies,
    `${result.value.companyName} — ${result.value.postingTitle}. Pending offers released. History kept.`,
    {
      link: {
        href: `/student/applications/${result.value.applicationId}`,
        label: "View application",
      },
      title: "Application withdrawn",
      tone: "success",
    }
  );

  return redirect(303, `/student/applications/${result.value.applicationId}`);
};

export const confirmInterviewAction = async ({
  cookies,
  locals,
  params,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();

  const candidate = {
    applicationId: applicationIdOf(params, formData),
  };

  const decoded = await decodeWith(confirmInterviewSchema, candidate, {
    applicationId: "Choose an application first.",
  });

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    confirmInterviewAttendance({
      actor,
      applicationId: decoded.value.applicationId,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(
    cookies,
    `${result.value.companyName} — ${result.value.postingTitle}. Attendance confirmed.`,
    {
      link: {
        href: `/student/applications/${decoded.value.applicationId}`,
        label: "View application",
      },
      title: "Interview confirmed",
      tone: "success",
    }
  );

  return redirect(303, `/student/applications/${decoded.value.applicationId}`);
};

export const rescheduleInterviewAction = async ({
  cookies,
  locals,
  params,
  request,
}: ActionInput) => {
  const actor = await requireStudent(locals);
  const formData = await request.formData();

  const applicationId = params.application ?? "";

  const candidate = {
    applicationId,
    reason: formText(formData, "reason"),
  };

  const decoded = await decodeWith(requestInterviewRescheduleSchema, candidate);

  if (!decoded.ok) {
    return decoded.response;
  }

  const result = await runServerEffect(
    requestInterviewReschedule({
      actor,
      applicationId: decoded.value.applicationId,
      reason: decoded.value.reason,
    })
  );

  if (!result.ok) {
    return failureResponse(result.error, candidate);
  }

  setStudentFlash(
    cookies,
    `${result.value.companyName} — ${result.value.postingTitle}. Original schedule remains until the employer approves.`,
    {
      link: {
        href: `/student/applications/${applicationId}`,
        label: "View application",
      },
      title: "Reschedule request sent",
      tone: "success",
    }
  );

  return redirect(303, `/student/applications/${applicationId}`);
};
