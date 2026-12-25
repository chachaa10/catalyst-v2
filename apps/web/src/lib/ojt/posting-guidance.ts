import type {
  PostingStatus,
  PublishBlockCode,
} from "@catalyst-v2/core/internships-client";
import { publishBlockCodes } from "@catalyst-v2/core/internships-client";

const fixByCode: Record<PublishBlockCode, string> = {
  deadline_passed: "Set a later application deadline, then publish.",
  free_slot_missing: "Add one slot or more, then publish.",
  not_a_draft: "Open a draft posting.",
  takedown_review_required:
    "Correct the posting and wait for Company Auditor approval before republication.",
  term_not_active: "Wait for the school to open the term.",
};

const fallbackFix = "Check the company and the posting, then publish again.";

const isPublishBlockCode = (value: string): value is PublishBlockCode =>
  publishBlockCodes.some((candidate) => candidate === value);

export const publishBlockFixFor = (code: string) =>
  isPublishBlockCode(code) ? fixByCode[code] : fallbackFix;

interface EditLock {
  locked: boolean;
  reason: string;
  stillAllowed: string[];
}

const openLock: EditLock = { locked: false, reason: "", stillAllowed: [] };

export const editLockOf = (input: {
  applicationCount: number;
  status: PostingStatus;
}) => {
  if (input.status === "closed") {
    const lock: EditLock = {
      locked: true,
      reason: "A closed posting does not change.",
      stillAllowed: [
        "Read the posting and its close reason.",
        "Reopen it before the deadline while the term is active.",
        "Open a new posting for a new period.",
      ],
    };

    return lock;
  }

  if (input.applicationCount > 0) {
    const lock: EditLock = {
      locked: true,
      reason: "The first application locks the edit.",
      stillAllowed: [
        "Read the posting as students see it.",
        "Answer the applications that arrived.",
        "Close the posting with a reason.",
        "Open a new posting for a new period.",
      ],
    };

    return lock;
  }

  return openLock;
};
