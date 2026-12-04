import { fail } from "@sveltejs/kit";
import { z } from "zod";

import {
  getOwnCompany,
  requestCompanyMembership,
  saveOwnCompany,
  uploadRegistrationEvidence,
  uploadRepresentativeEvidence,
} from "#lib/server/ojt/employer.server.js";
import { ojtFailureStatus } from "#lib/server/ojt/result.server.js";
import type { OjtFailure } from "#lib/server/ojt/result.server.js";
import { readPdfFrom } from "#lib/server/ojt/upload.server.js";
import {
  employerActor,
  guardCompany,
  invalid,
  outcome,
  parseValues,
} from "@/routes/(employer)/employer/employer-action.server.js";
import { readCompany } from "@/routes/(employer)/employer/employer-reads.server.js";
import { employerScopeOf } from "@/routes/(employer)/employer/employer-scope.js";

import type { Actions, PageServerLoad } from "./$types";
import { joinCompanySchema, saveCompanySchema } from "./schemas.js";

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

export const load = (async ({ parent }) => {
  const { actor, user } = await parent();

  return {
    ...(await readCompany(actor)),
    accountName: "name" in user ? user.name.trim() : "",
    scope: employerScopeOf(actor),
  };
}) satisfies PageServerLoad;

const text = (body: FormData, name: string) => {
  const value = z.string().safeParse(body.get(name));

  return value.success ? value.data : "";
};

const uploadAction = async (
  locals: App.Locals,
  request: Request,
  kind: "registration" | "representative"
) => {
  const actor = await employerActor(locals);
  const body = await request.formData();
  guardCompany(actor, body);
  const upload = await readPdfFrom(body, "file");

  if (!upload.ok || upload.file === undefined) {
    return fail(400, { error: `${kind} evidence: ${upload.message}` });
  }

  const result =
    kind === "registration"
      ? await uploadRegistrationEvidence({ actor, file: upload.file })
      : await uploadRepresentativeEvidence({ actor, file: upload.file });

  if ("failure" in result) {
    return fail(ojtFailureStatus(result.failure), {
      error: result.failure.message,
    });
  }

  return outcome(true, {
    message:
      kind === "registration"
        ? "The evidence is with the Company Auditor. Recruitment opens when the company and your access both pass."
        : "The authority evidence is with the Company Auditor. It is a second, separate check.",
  });
};

export const actions = {
  evidence: async ({ locals, request }) =>
    await uploadAction(locals, request, "registration"),
  representative: async ({ locals, request }) =>
    await uploadAction(locals, request, "representative"),
  join: async ({ locals, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);

    const values = {
      actorName: text(body, "actorName"),
      companyName: text(body, "companyName"),
    };

    const parsed = parseValues(joinCompanySchema, values);

    if (!parsed.ok) {
      return invalid(parsed.message, values, parsed.errors);
    }

    const result = await requestCompanyMembership({
      actor,
      actorName: parsed.values.actorName,
      companyName: parsed.values.companyName,
    });

    if ("failure" in result) {
      const parsedFailure = failureSchema.safeParse(result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      return fail(ojtFailureStatus(failure), {
        error: failure.message,
        values,
      });
    }

    return outcome(true, {
      message:
        "The request waits for an Admin decision. It grants nothing until the Admin approves it.",
    });
  },
  save: async ({ locals, request }) => {
    const actor = await employerActor(locals);
    const body = await request.formData();
    guardCompany(actor, body);

    const values = {
      address: text(body, "address"),
      contactEmail: text(body, "contactEmail"),
      name: text(body, "name"),
    };

    const parsed = parseValues(saveCompanySchema, values);

    if (!parsed.ok) {
      return invalid(parsed.message, values, parsed.errors);
    }

    const current = await getOwnCompany({ actor });

    if (
      current.ok &&
      current.value.name === parsed.values.name &&
      current.value.address === parsed.values.address &&
      (current.value.contactEmail ?? "") === parsed.values.contactEmail
    ) {
      return outcome(false, {
        message: "The company details are already saved. No changes made.",
      });
    }

    const saved = await saveOwnCompany({
      actor,
      address: parsed.values.address,
      contactEmail: parsed.values.contactEmail,
      name: parsed.values.name,
    });

    if ("failure" in saved.result) {
      const parsedFailure = failureSchema.safeParse(saved.result.failure);

      const failure = parsedFailure.success
        ? parsedFailure.data
        : fallbackFailure;

      if (
        saved.duplicateCompanyName !== null &&
        saved.duplicateCompanyName.length > 0
      ) {
        return {
          outcome: {
            detail: failure.message,
            duplicateCompanyName: saved.duplicateCompanyName,
            message: `The school already holds ${saved.duplicateCompanyName} at that address.`,
            status: "unchanged" as const,
          },
        };
      }

      return fail(ojtFailureStatus(failure), {
        duplicateCompanyName: saved.duplicateCompanyName,
        error: failure.message,
        values,
      });
    }

    return outcome(true, {
      data: {
        address: parsed.values.address,
        contactEmail: parsed.values.contactEmail,
        name: parsed.values.name,
      },
      message: "The company record is saved.",
    });
  },
} satisfies Actions;
