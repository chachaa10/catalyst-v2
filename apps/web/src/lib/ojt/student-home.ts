import type { StatusTone } from "#lib/components/app/types.js";

import type { ClearanceView, WarWeekRow } from "./views.js";

export type ReadResult<T> = { ok: false } | { ok: true; value: T };

export type NextActionState =
  | "cleared"
  | "complete"
  | "due"
  | "returned"
  | "unavailable"
  | "with_adviser";

export interface NextAction {
  action: { href: string; label: string } | null;
  description: string;

  label: string;

  retry: boolean;
  state: NextActionState;
  title: string;
  tone: StatusTone;
}

export interface StudentHomeInput {
  clearance: ReadResult<ClearanceView | null>;

  hasPlacement: boolean;

  ojtComplete: boolean;

  targetReached: boolean;
  weeks: WarWeekRow[];
}

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value.length > 0;

const FOLDER_HREF = "/student/placement";
const FORMS_HREF = "/student/templates";
const RECORDS_HREF = "/student/records";
const WAR_HREF = "/student/war";

const latestSubmission = (clearance: ClearanceView) =>
  clearance.submissions.at(-1) ?? null;

export const returnReasonOf = (clearance: ClearanceView | null) => {
  if (!clearance) {
    return null;
  }

  const reason = latestSubmission(clearance)?.returnReason?.trim();

  return hasText(reason) ? reason : null;
};

const unavailableAction = () => ({
  action: null,
  description:
    "The folder status did not load, so this screen cannot tell whether the adviser needs a new folder. Retry the read. Do not send a new folder.",
  label: "Status not loaded",
  retry: true,
  state: "unavailable",
  title: "The folder status did not load",
  tone: "warning",
});

const completeAction = () => ({
  action: { href: RECORDS_HREF, label: "Open OJT records" },
  description:
    "Your adviser accepted the Narrative Report. Keep the signed papers. The school gives the grade outside Catalyst.",
  label: "Complete",
  retry: false,
  state: "complete",
  title: "OJT is complete",
  tone: "success",
});

const returnedAction = (clearance: ClearanceView) => {
  const reason = returnReasonOf(clearance);

  return {
    action: { href: FOLDER_HREF, label: "Open the initial folder" },
    description: hasText(reason)
      ? `The adviser returned the folder: ${reason} Send the full corrected set.`
      : "The adviser returned the folder. Send the full corrected set.",
    label: "Returned",
    retry: false,
    state: "returned",
    title: "Correct the initial folder",
    tone: "danger",
  };
};

const withAdviserAction = (clearance: ClearanceView) => {
  const adviser = clearance.adviserName?.trim();
  const who = hasText(adviser) ? adviser : "Your OJT Adviser";

  return {
    action: { href: FORMS_HREF, label: "Read the school forms" },
    description: `${who} checks your folder. Wait for the decision. You can start only after the adviser clears the folder.`,
    label: "With adviser",
    retry: false,
    state: "with_adviser",
    title: "With the OJT Adviser",
    tone: "warning",
  };
};

const clearedAction = (input: StudentHomeInput) => {
  if (input.weeks.some((week) => week.status === "returned")) {
    return {
      action: { href: WAR_HREF, label: "Open weekly reports" },
      description:
        "Get a new supervisor signature on the corrected week, then upload the signed copy.",
      label: "Cleared",
      retry: false,
      state: "cleared",
      title: "Upload the corrected week",
      tone: "success",
    };
  }

  if (input.targetReached) {
    return {
      action: { href: RECORDS_HREF, label: "Open OJT records" },
      description:
        "Download the PEF, then upload the finished OJT Narrative Report.",
      label: "Cleared",
      retry: false,
      state: "cleared",
      title: "Finish the OJT records",
      tone: "success",
    };
  }

  return {
    action: { href: WAR_HREF, label: "Open weekly reports" },
    description:
      "Add the week, print it for the supervisor signature, then upload the signed copy.",
    label: "Cleared",
    retry: false,
    state: "cleared",
    title: "Report your week",
    tone: "success",
  };
};

const dueAction = () => ({
  action: { href: FOLDER_HREF, label: "Open the initial folder" },
  description:
    "Open the folder to send the signed acceptance form, the sealed MOA, and the SCR. The adviser clears the folder before you start.",
  label: "Due",
  retry: false,
  state: "due",
  title: "Send the initial folder",
  tone: "attention",
});

export const nextStudentAction = (input: StudentHomeInput) => {
  if (!input.clearance.ok) {
    return unavailableAction();
  }

  if (input.ojtComplete) {
    return completeAction();
  }

  const clearance = input.clearance.value;

  if (clearance?.state === "returned") {
    return returnedAction(clearance);
  }

  if (clearance?.state === "needs_review") {
    return withAdviserAction(clearance);
  }

  if (
    clearance?.state === "cleared" ||
    (clearance === null && input.hasPlacement)
  ) {
    return clearedAction(input);
  }

  return dueAction();
};
