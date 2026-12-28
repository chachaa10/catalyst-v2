import { fail } from "@sveltejs/kit";

import { diagnose } from "#lib/server/error-message.server.ts";

export const formValuesOf = (formData: FormData) => {
  const entries: [string, string][] = [];

  for (const [key, value] of formData.entries()) {
    if (value instanceof File || value.trim().length === 0) {
      continue;
    }

    entries.push([key, value]);
  }

  return Object.fromEntries(entries);
};

export const failureOf = (
  cause: unknown,
  action: string,
  labels?: Record<string, string>,
  target?: string
) => {
  const failure = diagnose(cause, labels);

  return fail(failure.status ?? 400, {
    action,
    error: failure.message,
    fieldErrors: failure.fieldErrors ?? {},
    ...(target === undefined ? undefined : { target }),
  });
};

export const targetOf = (formData: FormData, name: string) => {
  const value = formData.get(name);

  return value instanceof File || value === null ? "" : value;
};

export const coverageLabels = {
  agreementReference: "agreement reference",
  coveredFrom: "Enter the date the coverage starts.",
  coveredUntil: "Enter a valid coverage end date.",
  documentId: "the document reference",
  notarized: "Check that the MOA is notarized.",
  notes: "coverage notes",
  proposalId: "the linked MOA proposal",
} satisfies Record<string, string>;

export const holdLabels = {
  endsOn: "Enter a valid hold end date.",
  reason: "Enter a hold reason with five characters or more.",
  source: "Choose the hold source: school or company.",
  startsOn: "Enter the date the hold starts.",
} satisfies Record<string, string>;

export const releaseHoldLabels = {
  holdId: "Choose the hold to release.",
  reason: "Enter a release reason with five characters or more.",
} satisfies Record<string, string>;

export const overtimeLabels = {
  authorizationId: "Choose the overtime letter to decide.",
  decision: "Choose approve or deny.",
  reason: "Enter a denial reason with five characters or more.",
} satisfies Record<string, string>;

export const requirementModeLabels = {
  mode: "Choose a submission mode: physical, digital, both, or either.",
  requirementSlug: "Choose a requirement.",
} satisfies Record<string, string>;

export const requirementReviewLabels = {
  decision: "Choose approve or return.",
  reason: "Enter a return reason with five characters or more.",
  requirementSlug: "Choose a requirement.",
} satisfies Record<string, string>;

export const requirementReceiptLabels = {
  note: "receipt note",
  requirementSlug: "Choose a requirement.",
} satisfies Record<string, string>;

export const timeRecordReviewLabels = {
  breakMinutes: "Enter break minutes as a whole number.",
  correction: "Change at least one recorded value.",
  decision: "Choose approve, correct, or return.",
  reason: "Enter a return reason with five characters or more.",
  renderedMinutes: "Enter rendered minutes as a whole number.",
  slug: "Choose a time record to review.",
  timeIn: "Enter a valid time in.",
  timeOut: "Enter a valid time out.",
  workDate: "Enter a valid work date.",
} satisfies Record<string, string>;

export const moaProposalReviewLabels = {
  decision: "Choose approve or reject.",
  proposalSlug: "Choose an MOA proposal to review.",
  reason: "Enter a rejection reason with five characters or more.",
} satisfies Record<string, string>;

export const warDecideLabels = {
  decision: "Choose record or return.",
  reason: "Enter a reason with five characters or more.",
  recordedMinutes: "Enter the printed total as whole minutes.",
  submissionId: "Choose a weekly report.",
} satisfies Record<string, string>;

export const warReopenLabels = {
  reason: "Enter a reopen reason with five characters or more.",
  submissionId: "Choose a weekly report to reopen.",
} satisfies Record<string, string>;

export const warBatchLabels = {
  decision: "Choose record or return.",
  reason: "Enter a return reason with five characters or more.",
  recordedMinutes: "Enter printed totals as whole minutes.",
  submissionIds: "Select at least one weekly report to review.",
} satisfies Record<string, string>;

export const templatePublishLabels = {
  file: "Attach the template PDF file.",
  instructions: "Enter the instructions with 10 characters or more.",
  kind: "Choose a school form.",
  sectionCourseId: "Choose a section course.",
  variant: "Choose a template variant.",
} satisfies Record<string, string>;
