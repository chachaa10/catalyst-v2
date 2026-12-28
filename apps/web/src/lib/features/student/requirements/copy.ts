import type {
  RequirementBlockedReason,
  RequirementBlockedReasonFacts,
  RequirementDetailView as CoreRequirementDetailView,
  RequirementFileProblemFacts,
  RequirementFolderSummary,
  RequirementsListView as CoreRequirementsListView,
} from "@catalyst-v2/core/requirements";

import type { RequirementDetailView, RequirementsListView } from "./types.js";

export const requirementMinutesLabel = (minutes: number) => {
  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;

  if (hours === 0) {
    return `${rest} min`;
  }

  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

export const uploadErrorForFormats = (label: string) =>
  label === "PDF" ? "Upload a PDF file." : `Upload a ${label} file.`;

export const requirementFileProblemCopy = (
  problem: RequirementFileProblemFacts
) => {
  if (problem.kind === "file_failed_safety_check") {
    return "This file failed the safety check. Upload a clean PDF before submitting.";
  }

  if (problem.kind === "file_infected_scan") {
    return "The file failed the safety scan. Upload another file.";
  }

  if (problem.kind === "file_empty") {
    return "The file is empty.";
  }

  if (problem.kind === "file_too_large") {
    return "The file is larger than 10 MB.";
  }

  return uploadErrorForFormats(problem.allowedFormatsLabel);
};

const emptyFacts: RequirementBlockedReasonFacts = {
  label: null,
  officialMinutes: null,
  targetMinutes: null,
};

type ReasonCopy = (facts: RequirementBlockedReasonFacts) => string;

const requirementReasonCopy = new Map<string, ReasonCopy>([
  [
    "folder_all_ready",
    () => "All required initial documents are already submitted or approved.",
  ],
  [
    "folder_placement_closed",
    () => "This placement is closed. Records are read-only.",
  ],
  [
    "folder_placement_required",
    () => "Confirm your placement before submitting the initial folder.",
  ],
  [
    "folder_slot_missing",
    (facts) => `${facts.label ?? "Document"} is missing. Upload a draft first.`,
  ],
  [
    "folder_slot_needs_revision",
    (facts) =>
      `${facts.label ?? "Document"} needs a corrected file after the adviser's feedback.`,
  ],
  [
    "folder_slot_not_ready",
    (facts) =>
      `${facts.label ?? "Document"} is not ready for folder submission.`,
  ],
  [
    "folder_slot_rejected",
    (facts) =>
      `${facts.label ?? "Document"} was rejected. Request a correction through Help and requests.`,
  ],
  [
    "folder_slot_superseded",
    (facts) => `${facts.label ?? "Document"} was superseded.`,
  ],
  ["folder_slot_waived", (facts) => `${facts.label ?? "Document"} was waived.`],
  [
    "hours_below_target",
    (facts) => {
      const official = requirementMinutesLabel(facts.officialMinutes ?? 0);
      const target = requirementMinutesLabel(facts.targetMinutes ?? 0);

      return `Official approved hours are ${official} of ${target}. Final requirements open when official hours reach ${target}.`;
    },
  ],
  [
    "hours_gate_not_open",
    () =>
      "Final requirements open when official approved hours reach the target.",
  ],
  [
    "hours_no_placement",
    () => "Confirm your placement to see the approved hours gate.",
  ],
  [
    "hours_no_target",
    () => "The school has not confirmed the hours target for this program.",
  ],
  [
    "pef_below_target",
    (facts) => {
      const official = requirementMinutesLabel(facts.officialMinutes ?? 0);
      const target = requirementMinutesLabel(facts.targetMinutes ?? 0);

      return `The evaluation form opens after approved hours reach the target. Official approved hours are ${official} of ${target}.`;
    },
  ],
  [
    "pef_no_placement",
    () =>
      "The evaluation form opens after your placement is cleared and approved hours reach the target.",
  ],
  [
    "pef_no_target",
    (facts) => {
      const official = requirementMinutesLabel(facts.officialMinutes ?? 0);

      return `The evaluation form opens after your school confirms the hours target. Official approved hours are ${official}.`;
    },
  ],
  [
    "placement_closed",
    () => "This placement is closed. Records are read-only.",
  ],
  [
    "placement_required",
    () => "Requirements open after placement confirmation.",
  ],
  ["requirement_superseded", () => "This requirement was superseded."],
  ["requirement_waived", () => "This requirement was waived."],
]);

const copyFor = (code: string, facts: RequirementBlockedReasonFacts) => {
  const copy = requirementReasonCopy.get(code);

  return copy === undefined
    ? "Check this requirement and try again."
    : copy(facts);
};

export const requirementReasonCopyFor = (
  reason: RequirementBlockedReason | null
) => (reason === null ? null : copyFor(reason.code, reason.facts));

export const requirementReasonCodeCopyFor = (code: string) =>
  copyFor(code, emptyFacts);

export const requirementFolderSummaryCopy = (
  summary: RequirementFolderSummary
) => {
  const base = `${summary.readyCount} of ${summary.total} initial documents are ready.`;

  return summary.code === "folder_summary_submit"
    ? `${base} Submit the folder to send drafts and corrections for review.`
    : base;
};

export const requirementsListWithCopy = (view: CoreRequirementsListView) =>
  ({
    ...view,
    groups: view.groups.map((group) => ({
      ...group,
      items: group.items.map((item) => ({
        ...item,
        lockedReason: requirementReasonCopyFor(item.lockedReason),
      })),
    })),
    hours: {
      ...view.hours,
      blockedReason: requirementReasonCopyFor(view.hours.blockedReason),
    },
    initialFolder: {
      ...view.initialFolder,
      blockedReasons: view.initialFolder.blockedReasons.map(
        (reason) => requirementReasonCopyFor(reason) ?? ""
      ),
      folderSummary: requirementFolderSummaryCopy(
        view.initialFolder.folderSummary
      ),
    },
  }) satisfies RequirementsListView;

export const requirementDetailWithCopy = (view: CoreRequirementDetailView) =>
  ({
    ...view,
    lockedReason: requirementReasonCopyFor(view.lockedReason),
    templateLockedReason: requirementReasonCopyFor(view.templateLockedReason),
  }) satisfies RequirementDetailView;
