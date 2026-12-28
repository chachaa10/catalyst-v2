export const ojtTemplateKinds = [
  "endorsement_letter",
  "company_acceptance",
  "statement_of_co_responsibility",
  "memorandum_of_agreement",
  "apprentice_ledger",
  "weekly_accomplishment_report",
  "performance_evaluation_form",
] as const;

export type OjtTemplateKind = (typeof ojtTemplateKinds)[number];

export const ojtTemplateVariants = ["general", "named"] as const;

export type OjtTemplateVariant = (typeof ojtTemplateVariants)[number];

export const ojtTemplateLabels: Record<OjtTemplateKind, string> = {
  apprentice_ledger: "Ledger",
  company_acceptance: "Company acceptance form",
  endorsement_letter: "Endorsement letter",
  memorandum_of_agreement: "MOA",
  performance_evaluation_form: "Performance Evaluation Form (PEF)",
  statement_of_co_responsibility: "Statement of Co-Responsibility (SCR)",
  weekly_accomplishment_report: "Weekly Accomplishment Report (WAR)",
};

export const isOjtTemplateKind = (value: string): value is OjtTemplateKind =>
  ojtTemplateKinds.some((kind) => kind === value);

export const isOjtTemplateVariant = (
  value: string
): value is OjtTemplateVariant =>
  ojtTemplateVariants.some((variant) => variant === value);

export const isEndorsementTemplateKind = (kind: OjtTemplateKind) =>
  kind === "endorsement_letter";

export const normalizedTemplateVariant = (
  kind: OjtTemplateKind,
  variant: string | null | undefined
) => {
  if (!isEndorsementTemplateKind(kind)) {
    return null;
  }

  return variant === "named" ? "named" : "general";
};

export const templateVariantAllowed = (
  kind: OjtTemplateKind,
  variant: string | null | undefined
) => {
  if (!isEndorsementTemplateKind(kind)) {
    return true;
  }

  return (
    variant === null || variant === undefined || isOjtTemplateVariant(variant)
  );
};

export const ojtTemplateLabel = (
  kind: OjtTemplateKind,
  variant: OjtTemplateVariant | null | undefined
) => {
  if (isEndorsementTemplateKind(kind)) {
    return variant === "named"
      ? "Named endorsement letter"
      : "General endorsement letter";
  }

  return ojtTemplateLabels[kind];
};

export const requiresHoursTarget = (kind: OjtTemplateKind) =>
  kind === "performance_evaluation_form";

export const templateInstructionsMinLength = 10;
export const templateInstructionsMaxLength = 2000;

export const templateInstructionsProblem = (instructions: string) => {
  const text = instructions.trim();

  if (text.length < templateInstructionsMinLength) {
    return `Write the instructions with ${templateInstructionsMinLength} characters or more.`;
  }

  if (text.length > templateInstructionsMaxLength) {
    return `Keep the instructions to ${templateInstructionsMaxLength} characters.`;
  }

  return null;
};

export const nextTemplateVersion = (current: number | null) =>
  (current ?? 0) + 1;

export const templateInstructionsProblemReason = (instructions: string) => {
  const text = instructions.trim();

  if (text.length < templateInstructionsMinLength) {
    return "template_instructions_too_short";
  }

  if (text.length > templateInstructionsMaxLength) {
    return "template_instructions_too_long";
  }

  return null;
};
