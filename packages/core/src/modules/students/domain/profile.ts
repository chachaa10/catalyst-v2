import { Data } from "effect";

export const correctionStatuses = [
  "pending",
  "under_review",
  "approved",
  "rejected",
  "cancelled",
  "superseded",
] as const;

export type CorrectionStatus = (typeof correctionStatuses)[number];

export const profileProtectedFields = [
  "studentId",
  "givenName",
  "middleName",
  "surname",
  "extensionName",
  "birthday",
  "gender",
  "email",
] as const;

export type ProfileProtectedField = (typeof profileProtectedFields)[number];

export const onboardingSteps = [
  "school",
  "personal",
  "preferences",
  "review",
] as const;

export type OnboardingStep = (typeof onboardingSteps)[number];

export const maxProfilePhotoDefaultBytes = 2 * 1024 * 1024;
export const profilePhotoPrefix = "/student/profile/photo/";
export const profilePhotoTypes = ["image/jpeg", "image/png"] as const;

export class ProfileValidationError extends Data.TaggedError(
  "ProfileValidationError"
)<{
  readonly code: "VALIDATION";
  readonly fieldErrors: Record<string, string>;
  readonly message: string;
}> {}

export interface ProfileSkillOption {
  name: string;
  slug: string;
}

export interface ProfileResumeLink {
  fileName: string;
  sizeBytes: number;
  slug: string;
  uploadedAt: string;
}

export interface AccountCorrectionRow {
  createdAt: string;
  id: string;
  previousValues: Record<string, string | null> | null;
  proposedChanges: Record<string, string | null>;
  reason: string;
  reviewReason: string | null;
  reviewedAt: string | null;
  status: CorrectionStatus;
}

export interface ProfileChange {
  after: string | null;
  before: string | null;
  label: string;
}

export interface ReadinessItem {
  detail: string;
  href: string | null;
  key: string;
  label: string;
  state: "complete" | "missing" | "optional";
}

export interface ProfileReadiness {
  missingPrerequisites: number;
  optionalComplete: number;
  optionalItems: ReadinessItem[];
  optionalTotal: number;
  prerequisites: ReadinessItem[];
}

export interface StudentProfileEnrollment {
  institutionName: string;
  programAbbreviation: string;
  programName: string;
  requiredHoursDefault: number;
  sectionName: string;
  status: string;
  termName: string;
  termStatus: string;
  yearLevel: number;
}

export interface StudentProfilePlacement {
  adviserName: string | null;
  companyName: string;
  requiredHoursSnapshot: number;
  status: string;
}

export interface StudentProfileSnapshot {
  account: {
    address: string | null;
    birthday: string | null;
    email: string;
    extensionName: string | null;
    gender: string | null;
    givenName: string;
    image: string | null;
    middleName: string | null;
    phoneNumber: string | null;
    postalCode: string | null;
    surname: string;
    userId: string;
  };
  catalog: ProfileSkillOption[];
  corrections: AccountCorrectionRow[];
  enrollment: StudentProfileEnrollment | null;
  placement: StudentProfilePlacement | null;
  profile: {
    bio: string | null;
    preferredLocations: string | null;
    resume: ProfileResumeLink | null;
    studentId: string;
  };
  skills: ProfileSkillOption[];
}

export interface StudentProfileView {
  accountEmail: string;
  address: string | null;
  adviserName: string | null;
  birthday: string | null;
  bio: string | null;
  catalog: ProfileSkillOption[];
  companyName: string | null;
  corrections: AccountCorrectionRow[];
  enrollmentStatus: string | null;
  extensionName: string;
  gender: string | null;
  givenName: string;
  institutionName: string | null;
  legalName: string;
  middleName: string;
  officialMinutes: number | null;
  phoneNumber: string | null;
  photoFileSlug: string | null;
  photoMaxBytes: number;
  photoUrl: string | null;
  placementStatus: string | null;
  postalCode: string | null;
  preferredLocations: string | null;
  programAbbreviation: string | null;
  programName: string | null;
  readiness: ProfileReadiness;
  resume: ProfileResumeLink | null;
  sectionName: string | null;
  selectedSkills: ProfileSkillOption[];
  studentId: string;
  surname: string;
  termName: string | null;
  yearLevel: number | null;
}

export interface PersonalValidationResult {
  fieldErrors: Record<string, string>;
  value: {
    address: string | null;
    bio: string | null | undefined;
    phoneNumber: string;
    postalCode: string | null;
  };
}

export interface SkillsValidationResult {
  fieldErrors: Record<string, string>;
  preferredLocations: string | null | undefined;
  skillSlugs: string[];
}

export interface CorrectionCurrentValues {
  birthday: string;
  email: string;
  extensionName: string;
  gender: string;
  givenName: string;
  middleName: string;
  studentId: string;
  surname: string;
}

export interface CorrectionDraftValues {
  birthday?: string | undefined;
  email?: string | undefined;
  extensionName?: string | undefined;
  gender?: string | undefined;
  givenName?: string | undefined;
  middleName?: string | undefined;
  reason?: string | undefined;
  studentId?: string | undefined;
  surname?: string | undefined;
}

export interface CorrectionBuildResult {
  fieldErrors: Record<string, string>;
  previousValues: Record<string, string>;
  proposedChanges: Record<string, string>;
}

export interface ProfilePhotoCandidateInput {
  bytes: Uint8Array;
  declaredType: string;
  fileName: string;
  maxBytes: number;
  sizeBytes: number;
}

export interface ProfilePhotoCandidate {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ProfilePhotoCandidateResult {
  fieldErrors: Record<string, string>;
  value: ProfilePhotoCandidate | null;
}

export interface OnboardingSummary {
  address: string | null;
  hasPhoto: boolean;
  hasResume: boolean;
  phoneNumber: string;
  postalCode: string | null;
  preferredLocations: string | null;
  skillCount: number;
}

const trimText = (value: string | null | undefined) => (value ?? "").trim();

const emptyToNull = (value: string | null | undefined) => {
  const trimmed = trimText(value);

  return trimmed.length === 0 ? null : trimmed;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const studentIdPattern = /^[0-9]{8}$/u;
const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/u;
const phoneAllowedPattern = /^[0-9+\s().-]+$/u;
const unsafeName = /[\p{Cc}\p{Cf}]/gu;
const pathSeparator = /[/\\]/u;

export const isValidDateOnly = (value: string) => {
  if (!dateOnlyPattern.test(value)) {
    return false;
  }

  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

export const profilePhotoPath = (slug: string) => `${profilePhotoPrefix}${slug}`;

export const profilePhotoSlugFromImage = (image: string | null) => {
  if (image === null || !image.startsWith(profilePhotoPrefix)) {
    return null;
  }

  const slug = image.slice(profilePhotoPrefix.length).trim();

  return slug.length > 0 ? slug : null;
};

export const validatePersonalInput = (input: {
  address?: string | undefined;
  bio?: string | undefined;
  phoneNumber?: string | undefined;
  postalCode?: string | undefined;
}): PersonalValidationResult => {
  const fieldErrors: Record<string, string> = {};
  const phoneNumber = trimText(input.phoneNumber);

  if (phoneNumber.length === 0) {
    fieldErrors["phoneNumber"] = "Enter your phone number.";
  } else {
    const digits = phoneNumber.replaceAll(/\D/gu, "");

    if (
      !phoneAllowedPattern.test(phoneNumber) ||
      digits.length < 7 ||
      digits.length > 15
    ) {
      fieldErrors["phoneNumber"] =
        "Enter a valid phone number. Use 7 to 15 digits.";
    }
  }

  const address = emptyToNull(input.address);

  if (address !== null && address.length > 400) {
    fieldErrors["address"] = "Keep the address to 400 characters or fewer.";
  }

  const postalCode = emptyToNull(input.postalCode);

  if (postalCode !== null && postalCode.length > 10) {
    fieldErrors["postalCode"] =
      "Keep the postal code to 10 characters or fewer.";
  }

  let bio: string | null | undefined;

  if (input.bio !== undefined) {
    const trimmed = input.bio.trim();

    if (trimmed.length > 500) {
      fieldErrors["bio"] = "Keep the bio to 500 characters or fewer.";
    }

    bio = trimmed.length === 0 ? null : trimmed;
  }

  return {
    fieldErrors,
    value: {
      address: address !== null && address.length > 400 ? null : address,
      bio,
      phoneNumber,
      postalCode: postalCode !== null && postalCode.length > 10 ? null : postalCode,
    },
  };
};

export const validateSkillsInput = (input: {
  preferredLocations?: string | undefined;
  skills: readonly string[];
}): SkillsValidationResult => {
  const fieldErrors: Record<string, string> = {};
  const unique = [
    ...new Set(
      input.skills
        .map((slug) => slug.trim())
        .filter((slug) => slug.length > 0)
    ),
  ];

  if (unique.length > 50) {
    fieldErrors["skills"] = "Choose 50 skills or fewer.";
  }

  let preferredLocations: string | null | undefined;

  if (input.preferredLocations !== undefined) {
    const trimmed = input.preferredLocations.trim();

    if (trimmed.length > 300) {
      fieldErrors["preferredLocations"] =
        "Keep preferred locations to 300 characters or fewer.";
    }

    preferredLocations = trimmed.length === 0 ? null : trimmed;
  }

  return {
    fieldErrors,
    preferredLocations,
    skillSlugs: unique,
  };
};

const verifyProtectedValue = (
  field: ProfileProtectedField,
  raw: string
): string | null => {
  switch (field) {
    case "studentId":
      return studentIdPattern.test(raw)
        ? null
        : "Enter 8 digits for the student ID.";
    case "givenName":
      return raw.length === 0
        ? "Enter the given name."
        : raw.length > 100
          ? "Keep the given name to 100 characters or fewer."
          : null;
    case "surname":
      return raw.length === 0
        ? "Enter the surname."
        : raw.length > 100
          ? "Keep the surname to 100 characters or fewer."
          : null;
    case "middleName":
      return raw.length > 100
        ? "Keep the middle name to 100 characters or fewer."
        : null;
    case "extensionName":
      return raw.length > 30
        ? "Keep the extension name to 30 characters or fewer."
        : null;
    case "birthday":
      return isValidDateOnly(raw)
        ? null
        : "Enter a valid birthday in YYYY-MM-DD format.";
    case "gender":
      return raw.length > 50
        ? "Keep the gender to 50 characters or fewer."
        : null;
    case "email": {
      if (raw.length === 0) {
        return "Enter an email address.";
      }

      return emailPattern.test(raw) ? null : "Enter a valid email address.";
    }
    default:
      return null;
  }
};

const protectedFieldLabels: Record<ProfileProtectedField, string> = {
  birthday: "Birthday",
  email: "Email",
  extensionName: "Extension name",
  gender: "Gender",
  givenName: "Given name",
  middleName: "Middle name",
  studentId: "Student ID",
  surname: "Surname",
};

const requiredProtected = new Set<ProfileProtectedField>([
  "studentId",
  "givenName",
  "surname",
  "email",
]);

const correctionValueFor = (
  current: CorrectionCurrentValues,
  input: CorrectionDraftValues,
  field: ProfileProtectedField
) => {
  const currentValue = current[field];
  const raw = trimText(input[field]);

  if (field === "email") {
    return { currentValue, raw: raw.toLowerCase() };
  }

  return { currentValue, raw };
};

export const buildCorrectionRequest = (
  current: CorrectionCurrentValues,
  input: CorrectionDraftValues
): CorrectionBuildResult => {
  const fieldErrors: Record<string, string> = {};
  const proposedChanges: Record<string, string> = {};
  const previousValues: Record<string, string> = {};

  for (const field of profileProtectedFields) {
    const { currentValue, raw } = correctionValueFor(current, input, field);
    const required = requiredProtected.has(field);

    if (raw.length === 0 && !required) {
      continue;
    }

    if (raw.length === 0 && required) {
      const message = verifyProtectedValue(field, raw);

      if (message !== null) {
        fieldErrors[field] = `${protectedFieldLabels[field]}. ${message}`;
      }

      continue;
    }

    if (raw === currentValue.trim()) {
      continue;
    }

    if (!required && raw.length === 0) {
      continue;
    }

    const problem = verifyProtectedValue(field, raw);

    if (problem !== null) {
      fieldErrors[field] = problem;
      continue;
    }

    proposedChanges[field] = raw;
    previousValues[field] = currentValue;
  }

  const reason = trimText(input.reason);

  if (reason.length < 10) {
    fieldErrors["reason"] = "Give at least 10 characters for the reason.";
  } else if (reason.length > 1000) {
    fieldErrors["reason"] = "Keep the reason to 1000 characters or fewer.";
  }

  if (
    Object.keys(fieldErrors).length === 0 &&
    Object.keys(proposedChanges).length === 0
  ) {
    fieldErrors["reason"] =
      "Change at least one protected field and give a reason.";
  }

  return {
    fieldErrors,
    previousValues,
    proposedChanges,
  };
};

export const detectProfilePhotoType = (bytes: Uint8Array) => {
  if (
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  return null;
};

const safeProfilePhotoName = (value: string) => {
  const base = value.split(pathSeparator).at(-1) ?? "";

  return base.replaceAll(unsafeName, "").trim().slice(0, 200);
};

const megabyteLabel = (bytes: number) => {
  const value = Math.round((bytes / (1024 * 1024)) * 10) / 10;

  return Number.isInteger(value) ? String(value) : value.toFixed(1);
};

export const validateProfilePhotoCandidate = (
  input: ProfilePhotoCandidateInput
): ProfilePhotoCandidateResult => {
  const declaredType = input.declaredType.trim().toLowerCase();
  const fileName = safeProfilePhotoName(input.fileName);

  if (fileName.length === 0) {
    return {
      fieldErrors: { photo: "Choose a JPEG or PNG image." },
      value: null,
    };
  }

  if (!profilePhotoTypes.some((type) => type === declaredType)) {
    return {
      fieldErrors: { photo: "Upload a JPEG or PNG image." },
      value: null,
    };
  }

  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) {
    return {
      fieldErrors: { photo: "The file is empty." },
      value: null,
    };
  }

  if (input.sizeBytes > input.maxBytes) {
    return {
      fieldErrors: {
        photo: `The image is larger than ${megabyteLabel(input.maxBytes)} MB.`,
      },
      value: null,
    };
  }

  if (
    input.bytes.byteLength !== input.sizeBytes ||
    detectProfilePhotoType(input.bytes) !== declaredType
  ) {
    return {
      fieldErrors: {
        photo: "The file bytes do not match the declared type or size.",
      },
      value: null,
    };
  }

  return {
    fieldErrors: {},
    value: {
      fileName,
      mimeType: declaredType,
      sizeBytes: input.sizeBytes,
    },
  };
};

const skillNames = (skills: readonly ProfileSkillOption[]) =>
  skills.map((skill) => skill.name).join(", ");

const readinessOf = (snapshot: StudentProfileSnapshot): ProfileReadiness => {
  const phone = emptyToNull(snapshot.account.phoneNumber);
  const enrollment = snapshot.enrollment;
  const schoolComplete =
    enrollment !== null &&
    enrollment.programName.trim().length > 0 &&
    enrollment.termName.trim().length > 0 &&
    enrollment.yearLevel > 0;

  const prerequisites: ReadinessItem[] = [
    {
      detail:
        phone === null
          ? "Add a phone number so the office and your adviser can reach you."
          : "Phone number is on file.",
      href: "/student/profile?section=personal",
      key: "phone",
      label: "Phone number",
      state: phone === null ? "missing" : "complete",
    },
    {
      detail: schoolComplete
        ? "Program, year level, section and term are on file. Review them or request a correction."
        : "Review your school details in onboarding.",
      href: "/student/onboarding?step=school",
      key: "school_details",
      label: "School details review",
      state: schoolComplete ? "complete" : "missing",
    },
  ];

  const optionalItems: ReadinessItem[] = [
    {
      detail:
        emptyToNull(snapshot.account.address) === null
          ? "Add a residential address."
          : "Residential address is on file.",
      href: "/student/profile?section=personal",
      key: "address",
      label: "Address",
      state:
        emptyToNull(snapshot.account.address) === null ? "optional" : "complete",
    },
    {
      detail:
        emptyToNull(snapshot.account.postalCode) === null
          ? "Add a postal code."
          : "Postal code is on file.",
      href: "/student/profile?section=personal",
      key: "postal_code",
      label: "Postal code",
      state:
        emptyToNull(snapshot.account.postalCode) === null
          ? "optional"
          : "complete",
    },
    {
      detail:
        profilePhotoSlugFromImage(snapshot.account.image) === null
          ? "Add a profile photo."
          : "Profile photo is on file.",
      href: "/student/profile?section=personal",
      key: "photo",
      label: "Profile photo",
      state:
        profilePhotoSlugFromImage(snapshot.account.image) === null
          ? "optional"
          : "complete",
    },
    {
      detail:
        snapshot.skills.length === 0
          ? "Add skills from the catalog to improve recommendations."
          : `${snapshot.skills.length} ${snapshot.skills.length === 1 ? "skill" : "skills"} selected.`,
      href: "/student/profile?section=skills",
      key: "skills",
      label: "Skills",
      state: snapshot.skills.length === 0 ? "optional" : "complete",
    },
    {
      detail:
        emptyToNull(snapshot.profile.preferredLocations) === null
          ? "Add preferred locations to improve recommendations."
          : "Preferred locations are on file.",
      href: "/student/profile?section=skills",
      key: "preferred_locations",
      label: "Preferred locations",
      state:
        emptyToNull(snapshot.profile.preferredLocations) === null
          ? "optional"
          : "complete",
    },
    {
      detail:
        snapshot.profile.resume === null
          ? "Upload a résumé for applications."
          : `Current résumé: ${snapshot.profile.resume.fileName}.`,
      href: "/student/documents",
      key: "resume",
      label: "Résumé",
      state: snapshot.profile.resume === null ? "optional" : "complete",
    },
    {
      detail:
        "Ask your adviser about the endorsement process. This release does not store an endorsement file.",
      href: "/student/documents",
      key: "endorsement",
      label: "Endorsement letter",
      state: "optional",
    },
  ];

  return {
    missingPrerequisites: prerequisites.filter(
      (item) => item.state === "missing"
    ).length,
    optionalComplete: optionalItems.filter(
      (item) => item.state === "complete"
    ).length,
    optionalItems,
    optionalTotal: optionalItems.length,
    prerequisites,
  };
};

export const buildProfileView = (
  snapshot: StudentProfileSnapshot,
  photoMaxBytes: number = maxProfilePhotoDefaultBytes
): StudentProfileView => {
  const { account, enrollment, placement } = snapshot;
  const legalName = [
    account.givenName,
    account.middleName ?? "",
    account.surname,
    account.extensionName ?? "",
  ]
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .join(" ");
  const photoFileSlug = profilePhotoSlugFromImage(account.image);
  const officialMinutes =
    placement !== null && placement.requiredHoursSnapshot > 0
      ? placement.requiredHoursSnapshot * 60
      : enrollment !== null
        ? enrollment.requiredHoursDefault * 60
        : null;

  return {
    accountEmail: account.email,
    address: emptyToNull(account.address),
    adviserName: placement?.adviserName ?? null,
    birthday: emptyToNull(account.birthday),
    bio: emptyToNull(snapshot.profile.bio),
    catalog: snapshot.catalog,
    companyName: placement?.companyName ?? null,
    corrections: snapshot.corrections,
    enrollmentStatus: enrollment?.status ?? null,
    extensionName: account.extensionName ?? "",
    gender: emptyToNull(account.gender),
    givenName: account.givenName,
    institutionName: enrollment?.institutionName ?? null,
    legalName,
    middleName: account.middleName ?? "",
    officialMinutes,
    phoneNumber: emptyToNull(account.phoneNumber),
    photoFileSlug,
    photoMaxBytes,
    photoUrl:
      photoFileSlug === null ? null : profilePhotoPath(photoFileSlug),
    placementStatus: placement?.status ?? null,
    postalCode: emptyToNull(account.postalCode),
    preferredLocations: emptyToNull(snapshot.profile.preferredLocations),
    programAbbreviation: enrollment?.programAbbreviation ?? null,
    programName: enrollment?.programName ?? null,
    readiness: readinessOf(snapshot),
    resume: snapshot.profile.resume,
    sectionName: enrollment?.sectionName ?? null,
    selectedSkills: snapshot.skills,
    studentId: snapshot.profile.studentId,
    surname: account.surname,
    termName: enrollment?.termName ?? null,
    yearLevel: enrollment?.yearLevel ?? null,
  };
};

export const selectedSkillLabels = (skills: readonly ProfileSkillOption[]) =>
  skillNames(skills);

export const onboardingSummaryOf = (
  snapshot: StudentProfileSnapshot
): OnboardingSummary => ({
  address: emptyToNull(snapshot.account.address),
  hasPhoto: profilePhotoSlugFromImage(snapshot.account.image) !== null,
  hasResume: snapshot.profile.resume !== null,
  phoneNumber: trimText(snapshot.account.phoneNumber),
  postalCode: emptyToNull(snapshot.account.postalCode),
  preferredLocations: emptyToNull(snapshot.profile.preferredLocations),
  skillCount: snapshot.skills.length,
});

export const correctionCurrentValues = (
  snapshot: StudentProfileSnapshot
): CorrectionCurrentValues => ({
  birthday: snapshot.account.birthday ?? "",
  email: snapshot.account.email,
  extensionName: snapshot.account.extensionName ?? "",
  gender: snapshot.account.gender ?? "",
  givenName: snapshot.account.givenName,
  middleName: snapshot.account.middleName ?? "",
  studentId: snapshot.profile.studentId,
  surname: snapshot.account.surname,
});

export const firstFieldErrorMessage = (
  fieldErrors: Record<string, string>,
  fallback: string
) => Object.values(fieldErrors)[0] ?? fallback;
