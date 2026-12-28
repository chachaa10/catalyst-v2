export const requirementSubmissionModes = [
  "physical",
  "digital",
  "both",
  "either",
] as const;

export type RequirementSubmissionMode =
  (typeof requirementSubmissionModes)[number];

export const requirementSubmissionModeLabels: Record<
  RequirementSubmissionMode,
  string
> = {
  both: "Physical and digital",
  digital: "Digital only",
  either: "Physical or digital",
  physical: "Physical only",
};

export const requirementSubmissionModeOf = (value: string | null | undefined) =>
  requirementSubmissionModes.find((mode) => mode === value) ?? "digital";

export const modeRequiresDigital = (mode: RequirementSubmissionMode) =>
  mode === "digital" || mode === "both" || mode === "either";

export const modeRequiresPhysical = (mode: RequirementSubmissionMode) =>
  mode === "physical" || mode === "both";

export const modeAllowsDigital = (mode: RequirementSubmissionMode) =>
  mode !== "physical";

export const modeAllowsPhysical = (mode: RequirementSubmissionMode) =>
  mode !== "digital";

export const submissionRequirementSatisfied = (input: {
  digitalApproved: boolean;
  mode: RequirementSubmissionMode;
  physicalReceived: boolean;
}) => {
  if (input.mode === "physical") {
    return input.physicalReceived;
  }

  if (input.mode === "digital") {
    return input.digitalApproved;
  }

  if (input.mode === "both") {
    return input.digitalApproved && input.physicalReceived;
  }

  return input.digitalApproved || input.physicalReceived;
};
