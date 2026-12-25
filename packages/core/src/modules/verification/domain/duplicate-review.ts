export const duplicateReviewStatuses = [
  "possible",
  "confirmed",
  "dismissed",
] as const;

export type DuplicateReviewStatus = (typeof duplicateReviewStatuses)[number];

export const duplicateResolutionStatuses = ["confirmed", "dismissed"] as const;

export type DuplicateResolutionStatus =
  (typeof duplicateResolutionStatuses)[number];

export const duplicateReviewStatusLabels: Record<
  DuplicateReviewStatus,
  string
> = {
  possible: "Possible duplicate",
  confirmed: "Confirmed duplicate",
  dismissed: "Dismissed as separate company",
};

export const duplicateReasons = [
  "name",
  "address",
  "identifier",
  "branches",
  "contact_email",
  "email_domain",
  "contact_phone",
] as const;

export type DuplicateReason = (typeof duplicateReasons)[number];

export const duplicateReasonLabels: Record<DuplicateReason, string> = {
  name: "Similar registered name",
  address: "Same registered address",
  identifier: "Same registration number",
  branches: "Shared branch address",
  contact_email: "Same business email",
  email_domain: "Same business email domain",
  contact_phone: "Same business phone",
};

export interface DuplicateInput {
  readonly address?: string;
  readonly branches?: string;
  readonly companyName?: string;
  readonly contactEmail?: string;
  readonly contactPhone?: string;
  readonly registrationNumber?: string;
}

export interface DuplicateCandidateFacts {
  readonly address: string;
  readonly branches: readonly string[];
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly registeredName: string;
  readonly registrationNumber: string | null;
}

const publicEmailDomains = new Set([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "icloud.com",
  "outlook.com",
  "yahoo.com",
]);

export const normalizeDuplicateText = (value: string) =>
  value
    .normalize("NFKD")
    .replaceAll(/[\u0300-\u036F]/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .trim();

export const normalizeDuplicatePhone = (value: string) =>
  value.replaceAll(/\D+/gu, "");

export const emailDomain = (value: string) => {
  const at = value.lastIndexOf("@");

  if (at === -1) {
    return "";
  }

  const domain = value
    .slice(at + 1)
    .trim()
    .toLowerCase();

  return publicEmailDomains.has(domain) ? "" : domain;
};

export const splitDuplicateBranches = (value: string | undefined) => [
  ...new Set(
    (value ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
  ),
];

const nameMatches = (inputName: string, candidateName: string) => {
  const left = normalizeDuplicateText(inputName);
  const right = normalizeDuplicateText(candidateName);

  return (
    left.length > 0 &&
    right.length > 0 &&
    (left.includes(right) || right.includes(left))
  );
};

const addressMatches = (left: string, right: string) => {
  const first = normalizeDuplicateText(left);
  const second = normalizeDuplicateText(right);

  return first.length > 0 && second.length > 0 && first === second;
};

const normalizedPlaces = (values: readonly string[]) =>
  values.flatMap((value) => {
    const normalized = normalizeDuplicateText(value);

    return normalized.length > 0 ? [normalized] : [];
  });

const branchMatches = (
  input: { readonly address: string; readonly branches: readonly string[] },
  candidate: DuplicateCandidateFacts
) => {
  const inputAddress = normalizeDuplicateText(input.address);
  const candidateAddress = normalizeDuplicateText(candidate.address);
  const inputBranches = normalizedPlaces(input.branches);
  const candidateBranches = normalizedPlaces(candidate.branches);

  return (
    inputBranches.some((branch) => candidateBranches.includes(branch)) ||
    (candidateAddress.length > 0 && inputBranches.includes(candidateAddress)) ||
    (inputAddress.length > 0 && candidateBranches.includes(inputAddress))
  );
};

const identifierMatches = (
  inputRegistration: string,
  candidateRegistration: string
) =>
  inputRegistration.length > 0 && inputRegistration === candidateRegistration;

const emailMatches = (inputEmail: string, candidateEmail: string) =>
  inputEmail.length > 0 && inputEmail === candidateEmail;

const domainMatches = (inputEmail: string, candidateEmail: string) => {
  const inputDomain = emailDomain(inputEmail);
  const candidateDomain = emailDomain(candidateEmail);

  return inputDomain.length > 0 && inputDomain === candidateDomain;
};

const phoneMatches = (inputPhone: string, candidatePhone: string) =>
  inputPhone.length > 0 && inputPhone === candidatePhone;

export const duplicateReasonsFor = (
  input: DuplicateInput,
  candidate: DuplicateCandidateFacts
) => {
  const inputName = input.companyName ?? "";
  const inputAddress = input.address ?? "";

  const inputRegistration =
    input.registrationNumber?.trim().toLowerCase() ?? "";

  const inputEmail = input.contactEmail?.trim().toLowerCase() ?? "";

  const candidateRegistration =
    candidate.registrationNumber?.trim().toLowerCase() ?? "";

  const candidateEmail = candidate.contactEmail.trim().toLowerCase();

  const checks: readonly (readonly [DuplicateReason, boolean])[] = [
    ["name", nameMatches(inputName, candidate.registeredName)],
    ["address", addressMatches(inputAddress, candidate.address)],
    ["identifier", identifierMatches(inputRegistration, candidateRegistration)],
    [
      "branches",
      branchMatches(
        {
          address: inputAddress,
          branches: splitDuplicateBranches(input.branches),
        },
        candidate
      ),
    ],
    ["contact_email", emailMatches(inputEmail, candidateEmail)],
    ["email_domain", domainMatches(inputEmail, candidateEmail)],
    [
      "contact_phone",
      phoneMatches(
        normalizeDuplicatePhone(input.contactPhone ?? ""),
        normalizeDuplicatePhone(candidate.contactPhone)
      ),
    ],
  ];

  return checks.flatMap(([reason, matched]) => (matched ? [reason] : []));
};
