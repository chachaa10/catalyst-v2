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
}) => {
  if (input.alreadyApplied) {
    const note = {
      detail:
        "Your application is on file. Open My applications to read the next step.",
      label: "You applied",
      state: "applied",
    } satisfies PostingEligibilityNote;

    return note;
  }

  if (input.hasActivePlacement) {
    const note = {
      detail:
        "You already hold an active placement. The school does not take a second application while that placement is active.",
      label: "Not eligible now",
      state: "blocked",
    } satisfies PostingEligibilityNote;

    return note;
  }

  if (input.yearLevel === null) {
    const note = {
      detail: `This posting starts at year ${input.ojtStartYear}. The school checks your year level and enrollment when you apply.`,
      label: "Check eligibility",
      state: "unknown",
    } satisfies PostingEligibilityNote;

    return note;
  }

  if (input.yearLevel < input.ojtStartYear) {
    const note = {
      detail: `This posting starts at year ${input.ojtStartYear}. You are in year ${input.yearLevel}.`,
      label: "Not eligible yet",
      state: "blocked",
    } satisfies PostingEligibilityNote;

    return note;
  }

  const note = {
    detail: `Open to year ${input.ojtStartYear} and above students in your program. The school checks your enrollment when you apply.`,
    label: "Eligible to apply",
    state: "open",
  } satisfies PostingEligibilityNote;

  return note;
};
