import type {
  PostingStatus,
  PublishBlockCode,
} from "@catalyst-v2/core/internships";

/**
 * The two notes that the Employer posting screen reads.
 *
 * The core names the publish block and writes the message. This file names the
 * change that clears the block, and the work that the employer keeps after the
 * edit locks. The screen shows both, so a blocked action always carries its
 * next step.
 */

/** The fix for one block. A change the employer makes, not a repeat of it. */
const fixByCode: Record<PublishBlockCode, string> = {
  deadline_passed: "Set a later application deadline, then publish.",
  free_slot_missing: "Add one slot or more, then publish.",
  not_a_draft: "Open a draft posting.",
  term_not_active: "Wait for the school to open the term.",
};

const fallbackFix = "Check the company and the posting, then publish again.";

/** The fix for a named block. An unknown code still names the next check. */
export const publishBlockFixFor = (code: string): string =>
  fixByCode[code as PublishBlockCode] ?? fallbackFix;

/** The lock on the posting fields, and the work that stays open. */
export interface EditLock {
  locked: boolean;
  reason: string;
  stillAllowed: string[];
}

const openLock: EditLock = { locked: false, reason: "", stillAllowed: [] };

/**
 * The first application locks the fields (BR-071). A closed posting never
 * changes. The reason says why, and the list says what remains.
 */
export const editLockOf = (input: {
  applicationCount: number;
  status: PostingStatus;
}): EditLock => {
  if (input.status === "closed") {
    return {
      locked: true,
      reason: "A closed posting does not change.",
      stillAllowed: [
        "Read the posting and its close reason.",
        "Reopen it before the deadline while the term is active.",
        "Open a new posting for a new period.",
      ],
    };
  }
  if (input.applicationCount > 0) {
    return {
      locked: true,
      reason: "The first application locks the edit.",
      stillAllowed: [
        "Read the posting as students see it.",
        "Answer the applications that arrived.",
        "Close the posting with a reason.",
        "Open a new posting for a new period.",
      ],
    };
  }
  return openLock;
};
