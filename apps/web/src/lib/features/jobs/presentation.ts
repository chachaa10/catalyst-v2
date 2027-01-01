import {
  isPostingTakedownActive,
  postingStatusLabels,
  postingTakedownStatusLabels,
} from "@catalyst-v2/core/internships-client";
import type { ProfileChange } from "@catalyst-v2/core/students";

export interface PostingLike {
  applicationCount: number;
  status: string;
  takedownStatus: string | null;
}

export interface PostingOption {
  label: string;
  value: string;
}

export interface PostingComparable {
  applicationDeadline: string;
  conditions: string | null;
  description: string;
  endsAt: string;
  location: string;
  programCode: string;
  programId: string;
  slots: number;
  startsAt: string;
  title: string;
  workMode: string;
}

export type PostingChange = Omit<ProfileChange, "after" | "before"> & {
  after: string;
  before: string;
};

const labelFrom = (labels: Record<string, string>, value: string) =>
  Object.entries(labels).find(([key]) => key === value)?.[1] ?? value;

const workModeText = (mode: string) => (mode === "onsite" ? "Onsite" : mode);

export const postingStatusText = (status: string) =>
  labelFrom(postingStatusLabels, status);

export const takedownStatusText = (status: string | null) =>
  status === null ? null : labelFrom(postingTakedownStatusLabels, status);

export const optionLabel = (
  options: readonly PostingOption[],
  value: string | null,
  fallback = "Not recorded"
) =>
  value === null
    ? fallback
    : (options.find((item) => item.value === value)?.label ?? value);

export const postingTakedownActive = (status: string | null) =>
  isPostingTakedownActive(status);

export const postingTakedownDisplayed = (status: string | null) =>
  status !== null && status !== "cleared";

export const postingCapabilities = (posting: PostingLike) => {
  const { takedownStatus } = posting;
  const takedownActive = isPostingTakedownActive(takedownStatus);
  const normal = takedownStatus === null || takedownStatus === "cleared";

  return {
    canClose: posting.status === "published" && normal,
    canEdit:
      takedownStatus === "taken_down" ||
      takedownStatus === "returned" ||
      (normal && posting.status !== "closed" && posting.applicationCount === 0),
    canPublish:
      takedownStatus === "approved" || (normal && posting.status === "draft"),
    canRequestReview:
      takedownStatus === "taken_down" || takedownStatus === "returned",
    canTakeDown:
      (posting.status === "published" || posting.status === "closed") && normal,
    takedownActive,
  };
};

export const postingNextAction = (status: string | null) => {
  if (status === null) {
    return "";
  }

  switch (status) {
    case "pending_review": {
      return "The Company Auditor is reviewing the corrected posting. It stays hidden until approval and republication.";
    }

    case "approved": {
      return "The Company Auditor approved the correction. Publish the posting to make it available again.";
    }

    case "returned": {
      return "The Company Auditor returned the correction. Update the posting and request review again.";
    }

    case "taken_down": {
      return "Correct the posting and request Company Auditor review before republication.";
    }

    default: {
      return "";
    }
  }
};

export const postingFormChanges = (
  before: PostingComparable,
  after: PostingComparable
) => {
  const changes: PostingChange[] = [];

  const add = (
    label: string,
    beforeValue: string | number,
    afterValue: string | number,
    beforeText = String(beforeValue),
    afterText = String(afterValue)
  ) => {
    if (beforeValue !== afterValue) {
      changes.push({ after: afterText, before: beforeText, label });
    }
  };

  add("Title", before.title, after.title);
  add(
    "Program",
    before.programId,
    after.programId,
    before.programCode,
    after.programCode
  );
  add("Location", before.location, after.location);
  add("Slots", before.slots, after.slots);
  add(
    "Work arrangement",
    before.workMode,
    after.workMode,
    workModeText(before.workMode),
    workModeText(after.workMode)
  );
  add(
    "Application deadline",
    before.applicationDeadline.slice(0, 10),
    after.applicationDeadline.slice(0, 10)
  );
  add("Start date", before.startsAt.slice(0, 10), after.startsAt.slice(0, 10));
  add("End date", before.endsAt.slice(0, 10), after.endsAt.slice(0, 10));
  add("Description", before.description, after.description);
  add(
    "Conditions",
    before.conditions ?? "",
    after.conditions ?? "",
    before.conditions ?? "Not set",
    after.conditions ?? "Not set"
  );

  return changes;
};
