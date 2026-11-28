/**
 * The Student Home next action, for ticket #31.
 *
 * The model reads the latest folder status and returns one action.
 * The order is hard: a failed status read wins over every later step, so the
 * screen never asks for a new folder while the adviser may hold the papers.
 */
import type { StatusTone } from "#lib/components/app/types.js";

import type { ClearanceView, WarWeekRow } from "./views.js";

/** One read from the server. `ok: false` means the read did not answer. */
export type ReadResult<T> = { ok: false } | { ok: true; value: T };

export type NextActionState =
  | "cleared"
  | "complete"
  | "due"
  | "returned"
  | "unavailable"
  | "with_adviser";

export interface NextAction {
  /** The one main control. `null` means no safe action is known. */
  action: { href: string; label: string } | null;
  description: string;
  /** The status word the student reads first. */
  label: string;
  /** The status read failed, so the screen offers a retry. */
  retry: boolean;
  state: NextActionState;
  title: string;
  tone: StatusTone;
}

export interface StudentHomeInput {
  clearance: ReadResult<ClearanceView | null>;
  /** A live or completed placement holds the account. */
  hasPlacement: boolean;
  /** The adviser accepted the Narrative Report. */
  ojtComplete: boolean;
  /** The recorded hours reach the program target. */
  targetReached: boolean;
  weeks: WarWeekRow[];
}

const FOLDER_HREF = "/student/placement";
const FORMS_HREF = "/student/templates";
const RECORDS_HREF = "/student/records";
const WAR_HREF = "/student/war";

const latestSubmission = (clearance: ClearanceView) =>
  clearance.submissions.at(-1) ?? null;

/** The reason from the latest return, when the adviser wrote one. */
export const returnReasonOf = (
  clearance: ClearanceView | null
): string | null => {
  if (!clearance) {
    return null;
  }
  const reason = latestSubmission(clearance)?.returnReason?.trim();
  return reason && reason.length > 0 ? reason : null;
};

const unavailableAction = (): NextAction => ({
  action: null,
  description:
    "The folder status did not load, so this screen cannot tell whether the adviser needs a new folder. Retry the read. Do not send a new folder.",
  label: "Status not loaded",
  retry: true,
  state: "unavailable",
  title: "The folder status did not load",
  tone: "warning",
});

const completeAction = (): NextAction => ({
  action: { href: RECORDS_HREF, label: "Open OJT records" },
  description:
    "Your adviser accepted the Narrative Report. Keep the signed papers. The school gives the grade outside Catalyst.",
  label: "Complete",
  retry: false,
  state: "complete",
  title: "OJT is complete",
  tone: "success",
});

const returnedAction = (clearance: ClearanceView): NextAction => {
  const reason = returnReasonOf(clearance);
  return {
    action: { href: FOLDER_HREF, label: "Open the initial folder" },
    description: reason
      ? `The adviser returned the folder: ${reason} Send the full corrected set.`
      : "The adviser returned the folder. Send the full corrected set.",
    label: "Returned",
    retry: false,
    state: "returned",
    title: "Correct the initial folder",
    tone: "danger",
  };
};

const withAdviserAction = (clearance: ClearanceView): NextAction => {
  const adviser = clearance.adviserName?.trim();
  const who = adviser && adviser.length > 0 ? adviser : "Your OJT Adviser";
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

const clearedAction = (input: StudentHomeInput): NextAction => {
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

const dueAction = (): NextAction => ({
  action: { href: FOLDER_HREF, label: "Open the initial folder" },
  description:
    "Open the folder to send the signed acceptance form, the sealed MOA, and the SCR. The adviser clears the folder before you start.",
  label: "Due",
  retry: false,
  state: "due",
  title: "Send the initial folder",
  tone: "attention",
});

/**
 * The next action for Student Home.
 * The latest folder status decides the state. Only a cleared folder opens the
 * weekly work, and only a completed placement states that OJT is complete.
 */
export const nextStudentAction = (input: StudentHomeInput): NextAction => {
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
  /**
   * A live placement proves that the adviser cleared an earlier folder, so the
   * screen never asks for a second folder on that account.
   */
  if (
    clearance?.state === "cleared" ||
    (clearance === null && input.hasPlacement)
  ) {
    return clearedAction(input);
  }
  return dueAction();
};
