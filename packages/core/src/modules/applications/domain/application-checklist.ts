import type {
  PostingApplicationRequirement,
  StudentApplicationRequirement,
} from "./application";

const normalizeRequirementKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "_")
    .replaceAll(/^_+|_+$/gu, "");

const normalizeLabel = (value: string) =>
  value
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .trim();

const baselineKeysFor = (endorsementRequired: boolean) =>
  endorsementRequired
    ? new Set(["resume", "endorsement_letter"])
    : new Set(["resume"]);

const baselineLabelsFor = (endorsementRequired: boolean) =>
  endorsementRequired
    ? new Set(["resume", "endorsement letter"])
    : new Set(["resume"]);

export const applicationChecklistFor = (input: {
  endorsementRequired: boolean;
  postingRequirements?: readonly PostingApplicationRequirement[];
}) => {
  const checklist: StudentApplicationRequirement[] = [
    {
      instructions: "Choose the resume version this employer will read.",
      key: "resume",
      kind: "resume",
      label: "Resume",
      required: true,
      source: "school",
    },
  ];

  if (input.endorsementRequired) {
    checklist.push({
      instructions:
        "Choose an adviser-signed endorsement letter version this employer will read.",
      key: "endorsement_letter",
      kind: "endorsement_letter",
      label: "Endorsement letter",
      required: true,
      source: "school",
    });
  }

  const seenKeys = baselineKeysFor(input.endorsementRequired);
  const seenLabels = baselineLabelsFor(input.endorsementRequired);

  for (const requirement of input.postingRequirements ?? []) {
    const normalizedKey = normalizeRequirementKey(requirement.key);
    const normalizedLabel = normalizeLabel(requirement.label);

    if (
      normalizedKey.length === 0 ||
      seenKeys.has(normalizedKey) ||
      seenLabels.has(normalizedLabel)
    ) {
      continue;
    }

    seenKeys.add(normalizedKey);
    seenLabels.add(normalizedLabel);
    checklist.push({
      instructions:
        requirement.instructions ??
        "Choose a supporting document for this posting requirement.",
      key: requirement.key,
      kind: "additional_document",
      label: requirement.label,
      required: true,
      source: "posting",
    });
  }

  return checklist;
};

export const requirementDocumentIdFor = (
  requirement: StudentApplicationRequirement,
  selection: {
    endorsementDocumentId?: string | null | undefined;
    requirementFiles?: Readonly<Record<string, string>> | null | undefined;
    resumeDocumentId?: string | null | undefined;
  }
) => {
  if (requirement.kind === "resume") {
    const value = selection.resumeDocumentId?.trim() ?? "";

    return value.length === 0 ? null : value;
  }

  if (requirement.kind === "endorsement_letter") {
    const value = selection.endorsementDocumentId?.trim() ?? "";

    return value.length === 0 ? null : value;
  }

  const value = selection.requirementFiles?.[requirement.key]?.trim() ?? "";

  return value.length === 0 ? null : value;
};
