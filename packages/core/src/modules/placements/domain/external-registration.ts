import { Effect, Option, Schema } from "effect";

export const externalRequestStatuses = [
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
  "rejected",
  "withdrawn",
  "confirmed",
] as const;

export type ExternalRequestStatus = (typeof externalRequestStatuses)[number];

export const externalCompanyReviewStatuses = [
  "pending",
  "approved",
  "rejected",
  "revision_requested",
  "not_required",
] as const;

export type ExternalCompanyReviewStatus =
  (typeof externalCompanyReviewStatuses)[number];

export const ongoingRequestStatuses = [
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
] as const satisfies readonly ExternalRequestStatus[];

export const ongoingPlacementStatuses = [
  "pending_requirements",
  "pending_deployment",
  "active",
  "inactive",
  "pending_completion_review",
] as const;

export const editableRequestStatuses = [
  "draft",
  "needs_revision",
] as const satisfies readonly ExternalRequestStatus[];

export const withdrawableRequestStatuses = [
  "draft",
  "submitted",
  "under_review",
  "needs_revision",
  "approved",
] as const satisfies readonly ExternalRequestStatus[];

export const competingApplicationStatuses = [
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
] as const;

export const companyModes = ["verified", "new"] as const;

export type CompanyMode = (typeof companyModes)[number];

export const evidenceTypes = [
  "acceptance_letter",
  "job_offer",
  "moa",
  "other",
] as const;

export type EvidenceType = (typeof evidenceTypes)[number];

export const evidenceTypeLabels: Record<EvidenceType, string> = {
  acceptance_letter: "Acceptance letter",
  job_offer: "Job offer",
  moa: "Memorandum of Agreement",
  other: "Other acceptance evidence",
};

export const feedbackSections = [
  "company",
  "internship",
  "supervisor",
  "documents",
  "general",
] as const;

export type FeedbackSection = (typeof feedbackSections)[number];

export const feedbackSectionLabels: Record<FeedbackSection, string> = {
  company: "Company",
  documents: "Documents and proof",
  general: "General feedback",
  internship: "Internship",
  supervisor: "Supervisor",
};

export const feedbackSectionSteps: Record<FeedbackSection, number> = {
  company: 1,
  documents: 4,
  general: 1,
  internship: 2,
  supervisor: 3,
};

const requiredText = (max: number) =>
  Schema.String.pipe(
    Schema.check(Schema.isMinLength(1), Schema.isMaxLength(max))
  );

const optionalText = (max: number) =>
  Schema.String.pipe(
    Schema.check(Schema.isMaxLength(max)),
    Schema.withDecodingDefault(Effect.succeed(""))
  );

const emailPattern = /^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const phonePattern = /^$|^[0-9+()\-.\s]{7,30}$/u;
const datePattern = /^$|^\d{4}-\d{2}-\d{2}$/u;

const optionalEmail = Schema.String.pipe(
  Schema.check(Schema.isMaxLength(254), Schema.isPattern(emailPattern)),
  Schema.withDecodingDefault(Effect.succeed(""))
);

const requiredEmail = Schema.String.pipe(
  Schema.check(
    Schema.isMinLength(5),
    Schema.isMaxLength(254),
    Schema.isPattern(emailPattern)
  )
);

const requiredPhone = Schema.String.pipe(
  Schema.check(
    Schema.isMinLength(7),
    Schema.isMaxLength(30),
    Schema.isPattern(phonePattern)
  )
);

const optionalPhone = Schema.String.pipe(
  Schema.check(Schema.isMaxLength(30), Schema.isPattern(phonePattern)),
  Schema.withDecodingDefault(Effect.succeed(""))
);

const optionalDate = Schema.String.pipe(
  Schema.check(Schema.isPattern(datePattern)),
  Schema.withDecodingDefault(Effect.succeed(""))
);

export const newCompanySchema = Schema.Struct({
  registeredName: requiredText(255),
  industry: requiredText(100),
  addressLine: requiredText(200),
  cityMunicipality: requiredText(100),
  businessEmail: requiredEmail,
  businessPhone: requiredPhone,
  representativeFullName: optionalText(150),
  representativePosition: optionalText(100),
  representativeEmail: optionalEmail,
  representativePhone: optionalPhone,
  website: optionalText(255),
  description: optionalText(2000),
});

export type NewCompanyInput = Schema.Schema.Type<typeof newCompanySchema>;

export const verifiedCompanySelectionSchema = Schema.Struct({
  companySlug: requiredText(160),
});

export const companyStepSchema = Schema.Union([
  Schema.Struct({
    ...newCompanySchema.fields,
    companyMode: Schema.Literal("new"),
  }),
  Schema.Struct({
    ...verifiedCompanySelectionSchema.fields,
    companyMode: Schema.Literal("verified"),
  }),
]);

export type CompanyStepInput = Schema.Schema.Type<typeof companyStepSchema>;

export const internshipSchema = Schema.Struct({
  positionTitle: requiredText(200),
  responsibilities: requiredText(5000),
  workLocation: requiredText(200),
  schedule: requiredText(500),
  expectedStartDate: optionalDate,
  expectedEndDate: optionalDate,
  allowance: optionalText(120),
  notes: optionalText(4000),
});

export type InternshipInput = Schema.Schema.Type<typeof internshipSchema>;

export const supervisorSchema = Schema.Struct({
  supervisorName: requiredText(150),
  supervisorPosition: requiredText(100),
  supervisorEmail: optionalEmail,
  supervisorPhone: optionalPhone,
  supervisorDepartment: optionalText(100),
  supervisorAdditionalContact: optionalText(200),
});

export type SupervisorInput = Schema.Schema.Type<typeof supervisorSchema>;

export const evidenceTypeSchema = Schema.Literals(evidenceTypes);

export const evidenceSchema = Schema.Struct({
  evidenceType: evidenceTypeSchema,
  evidenceVersion: requiredText(100),
});

export type EvidenceInput = Schema.Schema.Type<typeof evidenceSchema>;

export const createDraftNewSchema = Schema.Struct({
  companyMode: Schema.Literal("new"),
  ...newCompanySchema.fields,
  ...internshipSchema.fields,
  ...supervisorSchema.fields,
  ...evidenceSchema.fields,
  confirmNewCompany: optionalText(5),
});

export const createDraftVerifiedSchema = Schema.Struct({
  companyMode: Schema.Literal("verified"),
  companySlug: requiredText(160),
  ...internshipSchema.fields,
  ...supervisorSchema.fields,
  ...evidenceSchema.fields,
});

export type CreateDraftNewInput = Schema.Schema.Type<
  typeof createDraftNewSchema
>;

export type CreateDraftVerifiedInput = Schema.Schema.Type<
  typeof createDraftVerifiedSchema
>;

export const requestIdSchema = Schema.Struct({
  requestId: requiredText(160),
});

export const withdrawSchema = Schema.Struct({
  requestId: requiredText(160),
  reason: optionalText(500),
});

export type WithdrawInput = Schema.Schema.Type<typeof withdrawSchema>;

export const acknowledgeSchema = Schema.Struct({
  requestId: requiredText(160),
  acknowledged: optionalText(5),
});

export const discardSchema = requestIdSchema;

export const externalRequestMetadataSchema = Schema.Struct({
  allowance: Schema.String.pipe(Schema.withDecodingDefault(Effect.succeed(""))),
  companyAddressLine: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  companyCity: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  companyFingerprint: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  companyMode: Schema.Literals(companyModes).pipe(
    Schema.withDecodingDefault(Effect.succeed("verified" as const))
  ),
  duplicateConfirmed: Schema.Boolean.pipe(
    Schema.withDecodingDefault(Effect.succeed(false))
  ),
  duplicateMatches: Schema.Array(Schema.String).pipe(
    Schema.withDecodingDefault(Effect.succeed<string[]>([]))
  ),
  evidenceType: evidenceTypeSchema.pipe(
    Schema.withDecodingDefault(Effect.succeed("acceptance_letter" as const))
  ),
  evidenceVersion: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  submittedCompanyFingerprint: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  supervisorAdditionalContact: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  supervisorDepartment: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  supervisorEmail: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  supervisorPhone: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
  supervisorPosition: Schema.String.pipe(
    Schema.withDecodingDefault(Effect.succeed(""))
  ),
});

export type ExternalRequestMetadata = Schema.Schema.Type<
  typeof externalRequestMetadataSchema
>;

const decodeJsonValue = Schema.decodeOption(
  Schema.fromJsonString(Schema.Unknown)
);

export const emptyExternalRequestMetadata: ExternalRequestMetadata = {
  allowance: "",
  companyAddressLine: "",
  companyCity: "",
  companyFingerprint: "",
  companyMode: "verified",
  duplicateConfirmed: false,
  duplicateMatches: [],
  evidenceType: "acceptance_letter",
  evidenceVersion: "",
  submittedCompanyFingerprint: "",
  supervisorAdditionalContact: "",
  supervisorDepartment: "",
  supervisorEmail: "",
  supervisorPhone: "",
  supervisorPosition: "",
};

const metadataPrefix = "ext-meta: ";

export const encodeStudentNotes = (
  metadata: Partial<ExternalRequestMetadata>,
  notes: string
) => {
  const payload = { ...emptyExternalRequestMetadata, ...metadata };
  const line = `${metadataPrefix}${JSON.stringify(payload)}`;

  return notes.trim().length === 0 ? line : `${line}\n${notes}`;
};

export const decodeStudentNotes = (raw: string | null) => {
  if (raw === null) {
    return { metadata: emptyExternalRequestMetadata, notes: "" };
  }

  const text = raw;

  if (!text.startsWith(metadataPrefix)) {
    return { metadata: emptyExternalRequestMetadata, notes: text };
  }

  const lineEnd = text.indexOf("\n");
  const line = lineEnd === -1 ? text : text.slice(0, lineEnd);
  const notes = lineEnd === -1 ? "" : text.slice(lineEnd + 1);

  const parsed = decodeJsonValue(line.slice(metadataPrefix.length));

  if (Option.isNone(parsed)) {
    return { metadata: emptyExternalRequestMetadata, notes: text };
  }

  return {
    metadata: Option.getOrElse(
      Schema.decodeUnknownOption(externalRequestMetadataSchema)(parsed.value),
      () => emptyExternalRequestMetadata
    ),
    notes,
  };
};

export const combineAddress = (addressLine: string, city: string) =>
  `${addressLine.trim()}, ${city.trim()}`;

export const supervisorContactOf = (email: string, phone: string) => {
  const parts = [email.trim(), phone.trim()].filter(
    (value) => value.length > 0
  );

  return parts.join(" / ");
};

export const normalizeCompanyText = (value: string) =>
  value
    .normalize("NFKD")
    .replaceAll(/[\u0300-\u036F]/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .trim();

export const normalizePhoneDigits = (value: string) =>
  value.replaceAll(/\D+/gu, "");

const publicEmailDomains = new Set([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "icloud.com",
  "outlook.com",
  "yahoo.com",
]);

export const emailDomainOf = (value: string) => {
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

export const companyFingerprint = (input: {
  address: string;
  businessEmail: string;
  businessPhone: string;
  description: string;
  industry: string;
  registeredName: string;
  representativeEmail: string;
  representativeFullName: string;
  representativePhone: string;
  representativePosition: string;
  website: string;
}) =>
  [
    normalizeCompanyText(input.registeredName),
    normalizeCompanyText(input.industry),
    normalizeCompanyText(input.address),
    input.businessEmail.trim().toLowerCase(),
    normalizePhoneDigits(input.businessPhone),
    normalizeCompanyText(input.representativeFullName),
    normalizeCompanyText(input.representativePosition),
    input.representativeEmail.trim().toLowerCase(),
    normalizePhoneDigits(input.representativePhone),
    input.website.trim().toLowerCase(),
    normalizeCompanyText(input.description),
  ].join("|");

export interface VerifiedCompanyCandidate {
  readonly address: string;
  readonly companyId: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly description: string | null;
  readonly industry: string;
  readonly registeredName: string;
  readonly website: string | null;
}

export interface VerifiedCompanyOption {
  readonly address: string;
  readonly companyId: string;
  readonly description: string | null;
  readonly industry: string;
  readonly registeredName: string;
  readonly website: string | null;
}

export const publicCompanyOption = (candidate: VerifiedCompanyCandidate) => ({
  address: candidate.address,
  companyId: candidate.companyId,
  description: candidate.description,
  industry: candidate.industry,
  registeredName: candidate.registeredName,
  website: candidate.website,
});

export type DuplicateReason =
  | "address"
  | "contact_email"
  | "contact_phone"
  | "email_domain"
  | "name";

export const duplicateReasonLabels: Record<DuplicateReason, string> = {
  address: "same address",
  contact_email: "same business email",
  contact_phone: "same business phone",
  email_domain: "same email domain",
  name: "similar registered name",
};

export interface DuplicateMatch {
  readonly address: string;
  readonly companyId: string;
  readonly industry: string;
  readonly reasons: readonly DuplicateReason[];
  readonly registeredName: string;
}

const nameMatches = (proposedName: string, candidateName: string) =>
  proposedName.length > 0 &&
  candidateName.length > 0 &&
  (proposedName === candidateName ||
    proposedName.includes(candidateName) ||
    candidateName.includes(proposedName));

const addressMatches = (proposedAddress: string, candidateAddress: string) =>
  proposedAddress.length > 0 &&
  candidateAddress.length > 0 &&
  proposedAddress === candidateAddress;

const emailMatches = (proposedEmail: string, contactEmail: string) =>
  proposedEmail.length > 0 &&
  contactEmail.trim().toLowerCase() === proposedEmail;

const domainMatches = (proposedDomain: string, candidateDomain: string) =>
  proposedDomain.length > 0 &&
  candidateDomain.length > 0 &&
  proposedDomain === candidateDomain;

const phoneMatches = (proposedPhone: string, contactPhone: string) =>
  proposedPhone.length > 0 &&
  normalizePhoneDigits(contactPhone) === proposedPhone;

const duplicateReasonsFor = (
  proposed: {
    address: string;
    domain: string;
    email: string;
    name: string;
    phone: string;
  },
  candidate: VerifiedCompanyCandidate,
  candidateAddress: string
) => {
  const reasons: DuplicateReason[] = [];

  if (
    nameMatches(proposed.name, normalizeCompanyText(candidate.registeredName))
  ) {
    reasons.push("name");
  }

  if (addressMatches(proposed.address, candidateAddress)) {
    reasons.push("address");
  }

  if (emailMatches(proposed.email, candidate.contactEmail)) {
    reasons.push("contact_email");
  }

  if (domainMatches(proposed.domain, emailDomainOf(candidate.contactEmail))) {
    reasons.push("email_domain");
  }

  if (phoneMatches(proposed.phone, candidate.contactPhone)) {
    reasons.push("contact_phone");
  }

  return reasons;
};

export const duplicateMatchesFor = (
  proposed: NewCompanyInput,
  candidates: readonly VerifiedCompanyCandidate[]
) => {
  const proposedName = normalizeCompanyText(proposed.registeredName);

  const proposedAddress = normalizeCompanyText(
    combineAddress(proposed.addressLine, proposed.cityMunicipality)
  );

  const proposedEmail = proposed.businessEmail.trim().toLowerCase();
  const proposedPhone = normalizePhoneDigits(proposed.businessPhone);
  const proposedDomain = emailDomainOf(proposed.businessEmail);
  const matches: DuplicateMatch[] = [];

  for (const candidate of candidates) {
    const reasons = duplicateReasonsFor(
      {
        address: proposedAddress,
        domain: proposedDomain,
        email: proposedEmail,
        name: proposedName,
        phone: proposedPhone,
      },
      candidate,
      normalizeCompanyText(candidate.address)
    );

    if (reasons.length > 0) {
      matches.push({
        address: candidate.address,
        companyId: candidate.companyId,
        industry: candidate.industry,
        reasons,
        registeredName: candidate.registeredName,
      });
    }
  }

  return matches;
};

export interface RequestFeedbackEntry {
  readonly message: string;
  readonly sections: readonly FeedbackSection[];
  readonly source: "adviser" | "company";
}

const sectionKeywords: Record<FeedbackSection, readonly RegExp[]> = {
  company: [
    /\bcompany\b/iu,
    /\bpermit\b/iu,
    /\bregistration\b/iu,
    /\brepresentative\b/iu,
    /\baddress\b/iu,
    /\bcontact\b/iu,
    /\bverif/iu,
  ],
  documents: [
    /\bdocument\b/iu,
    /\bproof\b/iu,
    /\bacceptance\b/iu,
    /\bletter\b/iu,
    /\bversion\b/iu,
    /\bfile\b/iu,
    /\bevidence\b/iu,
    /\bupload\b/iu,
  ],
  general: [],
  internship: [
    /\binternship\b/iu,
    /\bposition\b/iu,
    /\brole\b/iu,
    /\bresponsibilit/iu,
    /\bschedule\b/iu,
    /\blocation\b/iu,
    /\bdate/iu,
    /\ballowance\b/iu,
  ],
  supervisor: [/\bsupervisor\b/iu, /\bmanager\b/iu, /\bsupervis/iu],
};

const genericPositionSources = new Set([
  /\bposition\b/iu.source,
  /\brole\b/iu.source,
]);

const genericContactSources = new Set([/\bcontact\b/iu.source]);

const feedbackSectionKeys = [
  "company",
  "documents",
  "general",
  "internship",
  "supervisor",
] as const satisfies readonly FeedbackSection[];

const generalFeedbackSection: FeedbackSection = "general";

export const sectionsForReason = (reason: string) => {
  const supervisorMatched = sectionKeywords.supervisor.some((pattern) =>
    pattern.test(reason)
  );

  const matchesSection = (section: FeedbackSection) => {
    if (section === "general") {
      return false;
    }

    if (section === "supervisor") {
      return supervisorMatched;
    }

    return sectionKeywords[section].some((pattern) => {
      if (
        section === "internship" &&
        supervisorMatched &&
        genericPositionSources.has(pattern.source)
      ) {
        return false;
      }

      if (
        section === "company" &&
        supervisorMatched &&
        genericContactSources.has(pattern.source)
      ) {
        return false;
      }

      return pattern.test(reason);
    });
  };

  const matched: FeedbackSection[] = feedbackSectionKeys.filter((section) =>
    matchesSection(section)
  );

  return matched.length > 0 ? matched : [generalFeedbackSection];
};

export const feedbackEntriesFor = (input: {
  adviserReason: string | null;
  managerReason: string | null;
}) => {
  const entries: RequestFeedbackEntry[] = [];

  if (input.adviserReason !== null && input.adviserReason.trim().length > 0) {
    entries.push({
      message: input.adviserReason.trim(),
      sections: sectionsForReason(input.adviserReason),
      source: "adviser",
    });
  }

  if (input.managerReason !== null && input.managerReason.trim().length > 0) {
    entries.push({
      message: input.managerReason.trim(),
      sections: sectionsForReason(input.managerReason),
      source: "company",
    });
  }

  return entries;
};

export const isOneOf = <T extends string>(
  values: readonly T[],
  value: string | null | undefined
): value is T =>
  value !== null &&
  value !== undefined &&
  values.some((candidate) => candidate === value);

export const optionalDateToDate = (value: string | null | undefined) => {
  if (value === null || value === undefined || value.trim().length === 0) {
    return null;
  }

  const parsed = new Date(`${value.trim()}T00:00:00.000Z`);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const dateToInputValue = (value: Date | null | undefined) =>
  value === null || value === undefined ? "" : value.toISOString().slice(0, 10);

export const dateOrderProblem = (startValue: string, endValue: string) => {
  if (startValue.length === 0 || endValue.length === 0) {
    return null;
  }

  return endValue < startValue
    ? "Enter an end date on or after the start date."
    : null;
};

export const duplicateMatchIds = (matches: readonly DuplicateMatch[]) =>
  matches.map((match) => match.companyId);
