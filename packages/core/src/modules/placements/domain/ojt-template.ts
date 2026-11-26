/**
 * The seven school templates from the LCC OJT workflow.
 * The adviser publishes one current version for each kind to one section course.
 * A retired version stays out of every list and every download.
 */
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

/** The label from section 6 of the LCC OJT workflow. */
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
  (ojtTemplateKinds as readonly string[]).includes(value);

/** The PEF is the one template that waits for the hours target. */
export const requiresHoursTarget = (kind: OjtTemplateKind): boolean =>
  kind === "performance_evaluation_form";

export const templateInstructionsMinLength = 10;
export const templateInstructionsMaxLength = 2000;

export const templateInstructionsProblem = (
  instructions: string
): string | null => {
  const text = instructions.trim();
  if (text.length < templateInstructionsMinLength) {
    return `Write the instructions with ${templateInstructionsMinLength} characters or more.`;
  }
  if (text.length > templateInstructionsMaxLength) {
    return `Keep the instructions to ${templateInstructionsMaxLength} characters.`;
  }
  return null;
};

/** The next version of one kind for one section course. */
export const nextTemplateVersion = (current: number | null): number =>
  (current ?? 0) + 1;
