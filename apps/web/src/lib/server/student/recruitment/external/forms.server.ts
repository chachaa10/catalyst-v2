import {
  dateOrderProblem,
  supervisorContactOf,
} from "@catalyst-v2/core/placements";
import type {
  EvidenceInput,
  InternshipInput,
  NewCompanyInput,
  SupervisorInput,
} from "@catalyst-v2/core/placements";
import { fail } from "@sveltejs/kit";
import { Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

export const labels = {
  acknowledged: "acknowledgment",
  additionalContact: "additional contact",
  addressLine: "street address",
  allowance: "allowance",
  businessEmail: "business email address",
  businessPhone: "business phone number",
  cityMunicipality: "city or municipality",
  companyDescription: "company description",
  companyMode: "company choice",
  companySlug: "verified company",
  confirmNewCompany: "duplicate confirmation",
  description: "company description",
  evidenceType: "evidence type",
  evidenceVersion: "evidence version label",
  expectedEndDate: "end date",
  expectedStartDate: "start date",
  industry: "industry",
  notes: "notes",
  positionTitle: "position title",
  proofFile: "proof of acceptance",
  reason: "reason",
  registeredName: "registered company name",
  representativeEmail: "representative email address",
  representativeFullName: "representative full name",
  representativePhone: "representative phone number",
  representativePosition: "representative position",
  request: "registration request",
  requestId: "registration request",
  responsibilities: "responsibilities",
  schedule: "schedule",
  supervisorAdditionalContact: "additional contact",
  supervisorDepartment: "department",
  supervisorEmail: "supervisor email address",
  supervisorName: "supervisor name",
  supervisorPhone: "supervisor phone number",
  supervisorPosition: "supervisor position",
  website: "website",
  workLocation: "work location",
} as const;

export const formText = (formData: FormData, key: string, fallback = "") => {
  const value = formData.get(key);

  return value instanceof File || value === null ? fallback : value.trim();
};

export const decodeForm = async <A, I>(
  schema: Schema.Codec<A, I>,
  candidate: Record<string, string>
) => {
  const result = await runServerEffect(
    Schema.decodeUnknownEffect(schema)(candidate)
  );

  if (!result.ok) {
    const failure = diagnose(result.error, labels);

    return {
      ok: false as const,
      response: fail(failure.status ?? 400, {
        error: failure.message,
        fieldErrors: failure.fieldErrors ?? {},
      }),
    };
  }

  return { ok: true as const, value: result.value };
};

export const failureResponse = (cause: unknown) => {
  const failure = diagnose(cause, labels);

  return fail(failure.status ?? 400, {
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
  });
};

export const fieldError = (
  error: string,
  fieldErrors: Record<string, string>
) => fail(400, { error, fieldErrors });

export const companyCandidate = (formData: FormData) => ({
  addressLine: formText(formData, "addressLine"),
  businessEmail: formText(formData, "businessEmail"),
  businessPhone: formText(formData, "businessPhone"),
  cityMunicipality: formText(formData, "cityMunicipality"),
  description: formText(formData, "description"),
  industry: formText(formData, "industry"),
  registeredName: formText(formData, "registeredName"),
  representativeEmail: formText(formData, "representativeEmail"),
  representativeFullName: formText(formData, "representativeFullName"),
  representativePhone: formText(formData, "representativePhone"),
  representativePosition: formText(formData, "representativePosition"),
  website: formText(formData, "website"),
});

export const internshipCandidate = (formData: FormData) => ({
  allowance: formText(formData, "allowance"),
  expectedEndDate: formText(formData, "expectedEndDate"),
  expectedStartDate: formText(formData, "expectedStartDate"),
  notes: formText(formData, "notes"),
  positionTitle: formText(formData, "positionTitle"),
  responsibilities: formText(formData, "responsibilities"),
  schedule: formText(formData, "schedule"),
  workLocation: formText(formData, "workLocation"),
});

export const supervisorCandidate = (formData: FormData) => ({
  supervisorAdditionalContact: formText(
    formData,
    "supervisorAdditionalContact"
  ),
  supervisorDepartment: formText(formData, "supervisorDepartment"),
  supervisorEmail: formText(formData, "supervisorEmail"),
  supervisorName: formText(formData, "supervisorName"),
  supervisorPhone: formText(formData, "supervisorPhone"),
  supervisorPosition: formText(formData, "supervisorPosition"),
});

export const evidenceCandidate = (formData: FormData) => ({
  evidenceType: formText(formData, "evidenceType"),
  evidenceVersion: formText(formData, "evidenceVersion"),
});

export const companyStepProblems = (company: NewCompanyInput) => {
  if (
    company.representativeEmail.trim().length === 0 &&
    company.representativePhone.trim().length === 0
  ) {
    const message =
      "Enter an email address or phone number for the representative.";

    return {
      fieldErrors: {
        representativeEmail: message,
        representativePhone: message,
      },
      message,
    };
  }

  return null;
};

export const internshipStepProblems = (internship: InternshipInput) => {
  const problem = dateOrderProblem(
    internship.expectedStartDate,
    internship.expectedEndDate
  );

  return problem === null
    ? null
    : { fieldErrors: { expectedEndDate: problem }, message: problem };
};

export const supervisorStepProblems = (supervisor: SupervisorInput) => {
  if (
    supervisor.supervisorEmail.trim().length === 0 &&
    supervisor.supervisorPhone.trim().length === 0
  ) {
    const message =
      "Enter an email address or phone number for the supervisor.";

    return {
      fieldErrors: {
        supervisorEmail: message,
        supervisorPhone: message,
      },
      message,
    };
  }

  if (
    supervisorContactOf(supervisor.supervisorEmail, supervisor.supervisorPhone)
      .length > 100
  ) {
    const message =
      "Keep the supervisor contact details within 100 characters.";

    return {
      fieldErrors: {
        supervisorEmail: message,
        supervisorPhone: message,
      },
      message,
    };
  }

  return null;
};

export const isEvidenceInput = (value: unknown): value is EvidenceInput =>
  value !== null &&
  typeof value === "object" &&
  "evidenceType" in value &&
  "evidenceVersion" in value;

export const formatSubmittedTimestamp = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "now";
  }

  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(date);
};
