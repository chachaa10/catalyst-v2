/**
 * The short eligibility note on a posting card. The server checks the real
 * rule when the student applies. This note uses the facts that the screen can
 * read and states the unknown case without a promise.
 */
export type PostingEligibilityState =
  | "applied"
  | "blocked"
  | "open"
  | "unknown";

export interface PostingEligibilityNote {
  detail: string;
  label: string;
  state: PostingEligibilityState;
}

export const postingEligibilityNote = (input: {
  alreadyApplied: boolean;
  hasActivePlacement: boolean;
  ojtStartYear: number;
  yearLevel: number | null;
}): PostingEligibilityNote => {
  if (input.alreadyApplied) {
    return {
      detail:
        "Your application is on file. Open My applications to read the next step.",
      label: "You applied",
      state: "applied",
    };
  }
  if (input.hasActivePlacement) {
    return {
      detail:
        "You already hold an active placement. The school does not take a second application while that placement is active.",
      label: "Not eligible now",
      state: "blocked",
    };
  }
  if (input.yearLevel === null) {
    return {
      detail: `This posting starts at year ${input.ojtStartYear}. The school checks your year level and enrollment when you apply.`,
      label: "Check eligibility",
      state: "unknown",
    };
  }
  if (input.yearLevel < input.ojtStartYear) {
    return {
      detail: `This posting starts at year ${input.ojtStartYear}. You are in year ${input.yearLevel}.`,
      label: "Not eligible yet",
      state: "blocked",
    };
  }
  return {
    detail: `Open to year ${input.ojtStartYear} and above students in your program. The school checks your enrollment when you apply.`,
    label: "Eligible to apply",
    state: "open",
  };
};
