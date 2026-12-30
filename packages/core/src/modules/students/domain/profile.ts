import { Data } from "effect";

export type ProfileFieldErrorReason =
  | "enter_gender"
  | "bytes_mismatch"
  | "file_empty"
  | "choose_50_skills_or_fewer"
  | "choose_jpeg_or_png"
  | "choose_skills_from_catalog"
  | "email_required"
  | "enter_8_digits_student_id"
  | "enter_email_address"
  | "enter_given_name"
  | "enter_phone_number"
  | "enter_surname"
  | "enter_the_reason"
  | "enter_the_source"
  | "enter_valid_birthday"
  | "enter_valid_email_address"
  | "enter_valid_phone_number"
  | "given_name_required"
  | "image_too_large"
  | "keep_address_short"
  | "keep_bio_short"
  | "keep_extension_name_short"
  | "keep_gender_short"
  | "keep_given_name_short"
  | "keep_middle_name_short"
  | "keep_postal_code_short"
  | "keep_preferred_locations_short"
  | "keep_reason_to_1000_characters_or_fewer"
  | "keep_source_to_200_characters_or_fewer"
  | "keep_surname_short"
  | "no_change_with_reason"
  | "phone_number_required_onboarding"
  | "reason_too_short"
  | "student_id_required"
  | "surname_required"
  | "upload_key_invalid"
  | "upload_jpeg_or_png";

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
  readonly fieldErrors: Record<string, ProfileFieldErrorReason>;
  readonly photoMaxBytes?: number | undefined;
  readonly transient: false;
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
  fieldErrors: Record<string, ProfileFieldErrorReason>;
  value: {
    address: string | null;
    bio: string | null | undefined;
    phoneNumber: string;
    postalCode: string | null;
  };
}

export interface SkillsValidationResult {
  fieldErrors: Record<string, ProfileFieldErrorReason>;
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
  fieldErrors: Record<string, ProfileFieldErrorReason>;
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
  fieldErrors: Record<string, ProfileFieldErrorReason>;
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

export const profilePhotoPath = (slug: string) =>
  `${profilePhotoPrefix}${slug}`;

export const profilePhotoSlugFromImage = (image: string | null) => {
  if (image === null || !image.startsWith(profilePhotoPrefix)) {
    return null;
  }

  const slug = image.slice(profilePhotoPrefix.length).trim();

  return slug.length > 0 ? slug : null;
};

const phoneNumberReason = (phoneNumber: string) => {
  let reason: ProfileFieldErrorReason | null = null;

  if (phoneNumber.length === 0) {
    reason = "enter_phone_number";
  } else {
    const digits = phoneNumber.replaceAll(/\D/gu, "");

    if (
      !phoneAllowedPattern.test(phoneNumber) ||
      digits.length < 7 ||
      digits.length > 15
    ) {
      reason = "enter_valid_phone_number";
    }
  }

  return reason;
};

export const validatePersonalInput = (input: {
  address?: string | undefined;
  bio?: string | undefined;
  phoneNumber?: string | undefined;
  postalCode?: string | undefined;
}) => {
  const fieldErrors: Record<string, ProfileFieldErrorReason> = {};
  const phoneNumber = trimText(input.phoneNumber);
  const phoneReason = phoneNumberReason(phoneNumber);

  if (phoneReason !== null) {
    fieldErrors["phoneNumber"] = phoneReason;
  }

  const address = emptyToNull(input.address);

  if (address !== null && address.length > 400) {
    fieldErrors["address"] = "keep_address_short";
  }

  const postalCode = emptyToNull(input.postalCode);

  if (postalCode !== null && postalCode.length > 10) {
    fieldErrors["postalCode"] = "keep_postal_code_short";
  }

  let bio: string | null | undefined;

  if (input.bio !== undefined) {
    const trimmed = input.bio.trim();

    if (trimmed.length > 500) {
      fieldErrors["bio"] = "keep_bio_short";
    }

    bio = trimmed.length === 0 ? null : trimmed;
  }

  return {
    fieldErrors,
    value: {
      address: address !== null && address.length > 400 ? null : address,
      bio,
      phoneNumber,
      postalCode:
        postalCode !== null && postalCode.length > 10 ? null : postalCode,
    },
  };
};

export const validateSkillsInput = (input: {
  preferredLocations?: string | undefined;
  skills: readonly string[];
}) => {
  const fieldErrors: Record<string, ProfileFieldErrorReason> = {};

  const unique = [
    ...new Set(
      input.skills.map((slug) => slug.trim()).filter((slug) => slug.length > 0)
    ),
  ];

  if (unique.length > 50) {
    fieldErrors["skills"] = "choose_50_skills_or_fewer";
  }

  let preferredLocations: string | null | undefined;

  if (input.preferredLocations !== undefined) {
    const trimmed = input.preferredLocations.trim();

    if (trimmed.length > 300) {
      fieldErrors["preferredLocations"] = "keep_preferred_locations_short";
    }

    preferredLocations = trimmed.length === 0 ? null : trimmed;
  }

  return {
    fieldErrors,
    preferredLocations,
    skillSlugs: unique,
  };
};

const studentIdReason = (raw: string) =>
  studentIdPattern.test(raw)
    ? null
    : ("enter_8_digits_student_id" satisfies ProfileFieldErrorReason);

const givenNameReason = (raw: string) => {
  if (raw.length === 0) {
    return "enter_given_name" satisfies ProfileFieldErrorReason;
  }

  if (raw.length > 100) {
    return "keep_given_name_short" satisfies ProfileFieldErrorReason;
  }

  return null;
};

const surnameReason = (raw: string) => {
  if (raw.length === 0) {
    return "enter_surname" satisfies ProfileFieldErrorReason;
  }

  if (raw.length > 100) {
    return "keep_surname_short" satisfies ProfileFieldErrorReason;
  }

  return null;
};

const middleNameReason = (raw: string) =>
  raw.length > 100
    ? ("keep_middle_name_short" satisfies ProfileFieldErrorReason)
    : null;

const extensionNameReason = (raw: string) =>
  raw.length > 30
    ? ("keep_extension_name_short" satisfies ProfileFieldErrorReason)
    : null;

const birthdayReason = (raw: string) =>
  isValidDateOnly(raw)
    ? null
    : ("enter_valid_birthday" satisfies ProfileFieldErrorReason);

const emailReason = (raw: string) => {
  if (raw.length === 0) {
    return "enter_email_address" satisfies ProfileFieldErrorReason;
  }

  return emailPattern.test(raw)
    ? null
    : ("enter_valid_email_address" satisfies ProfileFieldErrorReason);
};

const genderReason = (raw: string) =>
  raw.length > 50
    ? ("keep_gender_short" satisfies ProfileFieldErrorReason)
    : null;

const verifyProtectedValue = (field: ProfileProtectedField, raw: string) => {
  if (field === "studentId") {
    return studentIdReason(raw);
  }

  if (field === "givenName") {
    return givenNameReason(raw);
  }

  if (field === "surname") {
    return surnameReason(raw);
  }

  if (field === "middleName") {
    return middleNameReason(raw);
  }

  if (field === "extensionName") {
    return extensionNameReason(raw);
  }

  if (field === "birthday") {
    return birthdayReason(raw);
  }

  if (field === "email") {
    return emailReason(raw);
  }

  if (field === "gender") {
    return genderReason(raw);
  }

  return null;
};

const requiredProtected = new Set<ProfileProtectedField>([
  "studentId",
  "givenName",
  "surname",
  "email",
]);

const requiredFieldReasons = new Map<
  ProfileProtectedField,
  ProfileFieldErrorReason
>([
  ["email", "email_required"],
  ["givenName", "given_name_required"],
  ["studentId", "student_id_required"],
  ["surname", "surname_required"],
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

type CorrectionFieldOutcome =
  | { readonly kind: "skip" }
  | { readonly kind: "error"; readonly reason: ProfileFieldErrorReason }
  | { readonly kind: "change"; readonly raw: string };

const correctionFieldOutcome = (
  field: ProfileProtectedField,
  raw: string,
  currentValue: string
) => {
  if (raw.length === 0) {
    if (!requiredProtected.has(field)) {
      return { kind: "skip" } satisfies CorrectionFieldOutcome;
    }

    const requiredProblem = verifyProtectedValue(field, raw);

    if (requiredProblem === null) {
      return { kind: "skip" } satisfies CorrectionFieldOutcome;
    }

    return {
      kind: "error",
      reason: requiredFieldReasons.get(field) ?? requiredProblem,
    } satisfies CorrectionFieldOutcome;
  }

  if (raw === currentValue.trim()) {
    return { kind: "skip" } satisfies CorrectionFieldOutcome;
  }

  const problem = verifyProtectedValue(field, raw);

  if (problem !== null) {
    return { kind: "error", reason: problem } satisfies CorrectionFieldOutcome;
  }

  return { kind: "change", raw } satisfies CorrectionFieldOutcome;
};

export const buildCorrectionRequest = (
  current: CorrectionCurrentValues,
  input: CorrectionDraftValues
) => {
  const fieldErrors: Record<string, ProfileFieldErrorReason> = {};
  const proposedChanges: Record<string, string> = {};
  const previousValues: Record<string, string> = {};

  for (const field of profileProtectedFields) {
    const { currentValue, raw } = correctionValueFor(current, input, field);
    const outcome = correctionFieldOutcome(field, raw, currentValue);

    if (outcome.kind === "error") {
      fieldErrors[field] = outcome.reason;
    }

    if (outcome.kind === "change") {
      proposedChanges[field] = outcome.raw;
      previousValues[field] = currentValue;
    }
  }

  const reason = trimText(input.reason);

  if (reason.length < 10) {
    fieldErrors["reason"] = "reason_too_short";
  } else if (reason.length > 1000) {
    fieldErrors["reason"] = "keep_reason_to_1000_characters_or_fewer";
  }

  if (
    Object.keys(fieldErrors).length === 0 &&
    Object.keys(proposedChanges).length === 0
  ) {
    fieldErrors["reason"] = "no_change_with_reason";
  }

  return {
    fieldErrors,
    previousValues,
    proposedChanges,
  };
};

export const detectProfilePhotoType = (bytes: Uint8Array) => {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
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

export const validateProfilePhotoCandidate = (
  input: ProfilePhotoCandidateInput
) => {
  const declaredType = input.declaredType.trim().toLowerCase();
  const fileName = safeProfilePhotoName(input.fileName);

  if (fileName.length === 0) {
    return {
      fieldErrors: { photo: "choose_jpeg_or_png" },
      value: null,
    } satisfies ProfilePhotoCandidateResult;
  }

  if (!profilePhotoTypes.some((type) => type === declaredType)) {
    return {
      fieldErrors: { photo: "upload_jpeg_or_png" },
      value: null,
    } satisfies ProfilePhotoCandidateResult;
  }

  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) {
    return {
      fieldErrors: { photo: "file_empty" },
      value: null,
    } satisfies ProfilePhotoCandidateResult;
  }

  if (input.sizeBytes > input.maxBytes) {
    return {
      fieldErrors: { photo: "image_too_large" },
      value: null,
    } satisfies ProfilePhotoCandidateResult;
  }

  if (
    input.bytes.byteLength !== input.sizeBytes ||
    detectProfilePhotoType(input.bytes) !== declaredType
  ) {
    return {
      fieldErrors: {
        photo: "bytes_mismatch",
      },
      value: null,
    } satisfies ProfilePhotoCandidateResult;
  }

  return {
    fieldErrors: {},
    value: {
      fileName,
      mimeType: declaredType,
      sizeBytes: input.sizeBytes,
    },
  } satisfies ProfilePhotoCandidateResult;
};

const skillNames = (skills: readonly ProfileSkillOption[]) =>
  skills.map((skill) => skill.name).join(", ");

const schoolDetailsComplete = (snapshot: StudentProfileSnapshot) => {
  const { enrollment } = snapshot;

  if (enrollment === null) {
    return false;
  }

  return (
    enrollment.programName.trim().length > 0 &&
    enrollment.termName.trim().length > 0 &&
    enrollment.yearLevel > 0
  );
};

const prerequisiteItems = (phone: string | null, schoolComplete: boolean) => {
  const items: ReadinessItem[] = [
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

  return items;
};

const presenceItem = (input: {
  absent: boolean;
  absentDetail: string;
  href: string;
  key: string;
  label: string;
  presentDetail: string;
}) => {
  const state: ReadinessItem["state"] = input.absent ? "optional" : "complete";

  return {
    detail: input.absent ? input.absentDetail : input.presentDetail,
    href: input.href,
    key: input.key,
    label: input.label,
    state,
  };
};

const optionalReadinessItems = (snapshot: StudentProfileSnapshot) => {
  const items: ReadinessItem[] = [
    presenceItem({
      absent: emptyToNull(snapshot.account.address) === null,
      absentDetail: "Add a residential address.",
      href: "/student/profile?section=personal",
      key: "address",
      label: "Address",
      presentDetail: "Residential address is on file.",
    }),
    presenceItem({
      absent: emptyToNull(snapshot.account.postalCode) === null,
      absentDetail: "Add a postal code.",
      href: "/student/profile?section=personal",
      key: "postal_code",
      label: "Postal code",
      presentDetail: "Postal code is on file.",
    }),
    presenceItem({
      absent: profilePhotoSlugFromImage(snapshot.account.image) === null,
      absentDetail: "Add a profile photo.",
      href: "/student/profile?section=personal",
      key: "photo",
      label: "Profile photo",
      presentDetail: "Profile photo is on file.",
    }),
    presenceItem({
      absent: snapshot.skills.length === 0,
      absentDetail: "Add skills from the catalog to improve recommendations.",
      href: "/student/profile?section=skills",
      key: "skills",
      label: "Skills",
      presentDetail: `${snapshot.skills.length} ${snapshot.skills.length === 1 ? "skill" : "skills"} selected.`,
    }),
    presenceItem({
      absent: emptyToNull(snapshot.profile.preferredLocations) === null,
      absentDetail: "Add preferred locations to improve recommendations.",
      href: "/student/profile?section=skills",
      key: "preferred_locations",
      label: "Preferred locations",
      presentDetail: "Preferred locations are on file.",
    }),
    {
      detail:
        snapshot.profile.resume === null
          ? "Upload a resume for applications."
          : `Current resume: ${snapshot.profile.resume.fileName}.`,
      href: "/student/documents",
      key: "resume",
      label: "Resume",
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

  return items;
};

const readinessOf = (snapshot: StudentProfileSnapshot) => {
  const phone = emptyToNull(snapshot.account.phoneNumber);
  const schoolComplete = schoolDetailsComplete(snapshot);
  const prerequisites = prerequisiteItems(phone, schoolComplete);
  const optionalItems = optionalReadinessItems(snapshot);

  return {
    missingPrerequisites: prerequisites.filter(
      (item) => item.state === "missing"
    ).length,
    optionalComplete: optionalItems.filter((item) => item.state === "complete")
      .length,
    optionalItems,
    optionalTotal: optionalItems.length,
    prerequisites,
  };
};

const legalNameOf = (account: StudentProfileSnapshot["account"]) =>
  [
    account.givenName,
    account.middleName ?? "",
    account.surname,
    account.extensionName ?? "",
  ]
    .flatMap((part) => {
      const trimmed = part.trim();

      return trimmed.length > 0 ? [trimmed] : [];
    })
    .join(" ");

const officialMinutesOf = (snapshot: StudentProfileSnapshot) => {
  const { enrollment, placement } = snapshot;

  if (placement !== null && placement.requiredHoursSnapshot > 0) {
    return placement.requiredHoursSnapshot * 60;
  }

  if (enrollment === null) {
    return null;
  }

  return enrollment.requiredHoursDefault * 60;
};

const placementFields = (placement: StudentProfileSnapshot["placement"]) => ({
  adviserName: placement?.adviserName ?? null,
  companyName: placement?.companyName ?? null,
  placementStatus: placement?.status ?? null,
});

const enrollmentIdentityFields = (
  enrollment: StudentProfileSnapshot["enrollment"]
) => ({
  enrollmentStatus: enrollment?.status ?? null,
  institutionName: enrollment?.institutionName ?? null,
  programAbbreviation: enrollment?.programAbbreviation ?? null,
  programName: enrollment?.programName ?? null,
});

const enrollmentTermFields = (
  enrollment: StudentProfileSnapshot["enrollment"]
) => ({
  sectionName: enrollment?.sectionName ?? null,
  termName: enrollment?.termName ?? null,
  yearLevel: enrollment?.yearLevel ?? null,
});

export const buildProfileView = (
  snapshot: StudentProfileSnapshot,
  photoMaxBytes: number = maxProfilePhotoDefaultBytes
) => {
  const { account, enrollment, placement } = snapshot;
  const photoFileSlug = profilePhotoSlugFromImage(account.image);

  return {
    accountEmail: account.email,
    address: emptyToNull(account.address),
    birthday: emptyToNull(account.birthday),
    bio: emptyToNull(snapshot.profile.bio),
    catalog: snapshot.catalog,
    corrections: snapshot.corrections,
    ...enrollmentIdentityFields(enrollment),
    ...enrollmentTermFields(enrollment),
    extensionName: account.extensionName ?? "",
    gender: emptyToNull(account.gender),
    givenName: account.givenName,
    legalName: legalNameOf(account),
    middleName: account.middleName ?? "",
    officialMinutes: officialMinutesOf(snapshot),
    phoneNumber: emptyToNull(account.phoneNumber),
    photoFileSlug,
    photoMaxBytes,
    photoUrl: photoFileSlug === null ? null : profilePhotoPath(photoFileSlug),
    ...placementFields(placement),
    postalCode: emptyToNull(account.postalCode),
    preferredLocations: emptyToNull(snapshot.profile.preferredLocations),
    readiness: readinessOf(snapshot),
    resume: snapshot.profile.resume,
    selectedSkills: snapshot.skills,
    studentId: snapshot.profile.studentId,
    surname: account.surname,
  };
};

export const selectedSkillLabels = (skills: readonly ProfileSkillOption[]) =>
  skillNames(skills);

export const onboardingSummaryOf = (snapshot: StudentProfileSnapshot) => ({
  address: emptyToNull(snapshot.account.address),
  hasPhoto: profilePhotoSlugFromImage(snapshot.account.image) !== null,
  hasResume: snapshot.profile.resume !== null,
  phoneNumber: trimText(snapshot.account.phoneNumber),
  postalCode: emptyToNull(snapshot.account.postalCode),
  preferredLocations: emptyToNull(snapshot.profile.preferredLocations),
  skillCount: snapshot.skills.length,
});

export const correctionCurrentValues = (snapshot: StudentProfileSnapshot) => ({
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
