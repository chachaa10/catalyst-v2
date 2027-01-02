import type { DiscoverySearchMetadata } from "./discovery-search";
import { generalJobSkills, programJobSkills } from "./program-skill-matches";

export const discoveryTabs = ["recommended", "all", "companies"] as const;

export type DiscoveryTab = (typeof discoveryTabs)[number];

export const discoveryPostingTabs = ["recommended", "all"] as const;

export type DiscoveryPostingTab = (typeof discoveryPostingTabs)[number];

export const discoverySorts = ["match", "newest", "closing", "slots"] as const;

export type DiscoverySort = (typeof discoverySorts)[number];

export const allowanceFilters = ["all", "paid", "unpaid"] as const;

export type AllowanceFilter = (typeof allowanceFilters)[number];

export const scheduleFilters = [
  "all",
  "full_day",
  "half_day",
  "other",
] as const;

export type ScheduleFilter = (typeof scheduleFilters)[number];

export const closingFilters = ["any", "7", "30", "90"] as const;

export type ClosingFilter = (typeof closingFilters)[number];

export const eligibilityFilters = ["all", "eligible"] as const;

export type EligibilityFilter = (typeof eligibilityFilters)[number];

export const scheduleCategories = ["full_day", "half_day", "other"] as const;

export type ScheduleCategory = (typeof scheduleCategories)[number];

export const scheduleCategoryLabels: Record<ScheduleCategory, string> = {
  full_day: "Full day",
  half_day: "Half day",
  other: "Other schedule",
};

export const discoveryPageSize = 20;

export const discoveryMatchWeights = {
  location: 0.2,
  program: 0.4,
  skills: 0.4,
} as const;

export const discoveryMatchWeightSettingKeys = {
  location: "matching.weight_location",
  program: "matching.weight_program",
  skills: "matching.weight_skills",
} as const;

export interface DiscoveryMatchWeights {
  readonly location: number;
  readonly program: number;
  readonly skills: number;
}

export type DiscoveryMatchWeightValues = {
  readonly [K in keyof DiscoveryMatchWeights]?: number | null;
};

const validMatchWeight = (value: number | null | undefined): value is number =>
  value !== null &&
  value !== undefined &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 1;

export const parseDiscoveryMatchWeights = (
  values: DiscoveryMatchWeightValues
) => {
  const { location, program, skills } = values;

  if (
    !validMatchWeight(location) ||
    !validMatchWeight(program) ||
    !validMatchWeight(skills)
  ) {
    return discoveryMatchWeights;
  }

  const total = location + program + skills;

  if (total <= 0 || Math.abs(total - 1) > 0.0001) {
    return discoveryMatchWeights;
  }

  return { location, program, skills };
};

export interface ProgramRef {
  readonly abbreviation: string;
  readonly name: string;
  readonly ojtStartYear: number;
  readonly slug: string;
}

export interface SkillRef {
  readonly archived?: boolean;
  readonly name: string;
  readonly slug: string;
}

export interface DiscoveryCriteria {
  readonly allowance: AllowanceFilter;
  readonly closing: ClosingFilter;
  readonly eligibility: EligibilityFilter;
  readonly industry: string;
  readonly location: string;
  readonly program: string;
  readonly q: string;
  readonly schedule: ScheduleFilter;
  readonly skills: readonly string[];
  readonly sort: DiscoverySort;
  readonly startFrom: string;
  readonly startTo: string;
  readonly tab: DiscoveryTab;
}

export interface DiscoveryQuery extends Omit<DiscoveryCriteria, "tab"> {
  readonly page: number;
  readonly posting: string | null;
  readonly savedSearch: string | null;
  readonly tab: DiscoveryTab | null;
}

export interface ApplicationAttempt {
  readonly postingSlug: string;
  readonly slug: string;
  readonly status: string;
}

export interface DiscoveryProfile {
  readonly activeEnrolled: boolean;
  readonly applications: readonly ApplicationAttempt[];
  readonly bookmarkedPostingSlugs: readonly string[];
  readonly hasResume: boolean;
  readonly ongoingPlacement: boolean;
  readonly preferredLocations: readonly string[];
  readonly program: ProgramRef | null;
  readonly skills: readonly SkillRef[];
  readonly yearLevel: number | null;
}

export interface CompanyPublicInfo {
  readonly address: string;
  readonly description: string | null;
  readonly industry: string;
  readonly name: string;
  readonly slug: string;
  readonly verified: boolean;
  readonly website: string | null;
}

export interface DiscoveryPostingRecord {
  readonly accepting?: boolean;
  readonly cutoff?: string;
  readonly postedDeadline?: string;
  readonly allowanceCategory?: import("./publication").AllowanceCategory | null;
  readonly branches?: readonly import("./publication").PostingBranchView[];
  readonly department?: string | null;
  readonly allowanceCentavos: number | null;
  readonly allowReapply: boolean;
  readonly capacity: number;
  readonly company: CompanyPublicInfo;
  readonly deadline: string;
  readonly description: string;
  readonly eligibleAllPrograms: boolean;
  readonly expectedStartDate: string | null;
  readonly id: string;
  readonly location: string;
  readonly preferredSkills: readonly SkillRef[];
  readonly programs: readonly ProgramRef[];
  readonly publishedAt: string | null;
  readonly qualifications: string | null;
  readonly remainingSlots: number;
  readonly requiredSkills: readonly SkillRef[];
  readonly responsibilities: string | null;
  readonly schedule: string | null;
  readonly slug: string;
  readonly title: string;
  readonly workArrangement: string;
}

export type EligibilityProblemCode =
  | "not_enrolled"
  | "program_mismatch"
  | "below_start_year"
  | "ongoing_placement"
  | "ongoing_application"
  | "reapply_blocked"
  | "missing_resume";

export interface EligibilityProblemFacts {
  readonly ownProgram: string | null;
  readonly postingPrograms: string | null;
  readonly startYear: number | null;
  readonly yearLevel: number | null;
}

export interface EligibilityProblem {
  readonly actionHref: string | null;
  readonly code: EligibilityProblemCode;
  readonly facts: EligibilityProblemFacts;
}

const eligibilityFacts = (
  ownProgram: string | null = null,
  postingPrograms: string | null = null,
  startYear: number | null = null,
  yearLevel: number | null = null
) =>
  ({
    ownProgram,
    postingPrograms,
    startYear,
    yearLevel,
  }) satisfies EligibilityProblemFacts;

export type MatchReasonCode =
  | "all_programs"
  | "program_match"
  | "matched_skills"
  | "program_job_skills"
  | "other_skills"
  | "preferred_location";

export interface AllProgramsMatchReason {
  readonly code: "all_programs";
}

export interface ProgramMatchReason {
  readonly code: "program_match";
  readonly program: string;
}

export interface MatchedSkillsReason {
  readonly code: "matched_skills";
  readonly skills: readonly string[];
}

export interface ProgramJobSkillsReason {
  readonly code: "program_job_skills";
  readonly program: string;
  readonly skills: readonly string[];
}

export interface OtherSkillsReason {
  readonly code: "other_skills";
  readonly skills: readonly string[];
}

export interface PreferredLocationReason {
  readonly code: "preferred_location";
  readonly location: string;
}

export type MatchReason =
  | AllProgramsMatchReason
  | ProgramMatchReason
  | MatchedSkillsReason
  | ProgramJobSkillsReason
  | OtherSkillsReason
  | PreferredLocationReason;

export interface SkillGap {
  readonly preferred: readonly SkillRef[];
  readonly required: readonly SkillRef[];
}

export interface PostingMatching {
  readonly matchedSkills: readonly string[];
  readonly missingSkills: SkillGap;
  readonly otherSkills: readonly string[];
  readonly reasons: readonly MatchReason[];
  readonly score: number;
}

export interface PostingEligibility {
  readonly eligible: boolean;
  readonly problems: readonly EligibilityProblem[];
}

export interface DocumentRequirement {
  readonly label: string;
  readonly note: string;
  readonly required: boolean;
}

export interface DiscoveryDocuments {
  readonly endorsement: DocumentRequirement;
  readonly resume: DocumentRequirement;
}

export const discoveryDocuments: DiscoveryDocuments = {
  endorsement: {
    label: "Endorsement letter",
    note: "The school requires an adviser-signed endorsement letter for internal applications.",
    required: true,
  },
  resume: {
    label: "Resume",
    note: "Attach your current resume when you apply.",
    required: true,
  },
};

export interface DiscoveredPosting extends DiscoveryPostingRecord {
  readonly allowanceContext: string;
  readonly documents: DiscoveryDocuments;
  readonly eligibility: PostingEligibility;
  readonly matching: PostingMatching;
  readonly saved: boolean;
  readonly scheduleCategory: ScheduleCategory;
}

export interface DiscoveryFacets {
  readonly industries: readonly string[];
  readonly programs: readonly {
    readonly label: string;
    readonly slug: string;
  }[];
  readonly skills: readonly string[];
}

export interface DiscoveryResult {
  readonly activeSavedSearch: SavedSearchView | null;
  readonly activeTab: DiscoveryTab;
  readonly defaultTab: DiscoveryPostingTab;
  readonly facets: DiscoveryFacets;
  readonly items: readonly DiscoveredPosting[];
  readonly page: number;
  readonly pageCount: number;
  readonly pageSize: number;
  readonly profileSufficient: boolean;
  readonly resultCount: number;
  readonly search: DiscoverySearchMetadata;
}

export type BookmarkAvailabilityState =
  | "available"
  | "deadline_passed"
  | "closed"
  | "filled"
  | "unavailable";

export interface UnavailableBookmark {
  readonly companyName: string | null;
  readonly deadline: string | null;
  readonly location: string | null;
  readonly postingSlug: string;
  readonly reason: string;
  readonly state: Exclude<BookmarkAvailabilityState, "available">;
  readonly title: string | null;
}

export interface SavedBookmarksResult {
  readonly available: readonly DiscoveredPosting[];
  readonly unavailable: readonly UnavailableBookmark[];
}

export interface BookmarkMutationResult {
  readonly available: boolean;
  readonly companyName: string | null;
  readonly postingId: string;
  readonly saved: boolean;
  readonly title: string | null;
}

export interface DeletedSavedSearch {
  readonly name: string;
}

export interface BookmarkRecord {
  readonly state?: BookmarkAvailabilityState;
  readonly capacity: number;
  readonly companyArchived: boolean;
  readonly companyName: string;
  readonly companyStatus: string;
  readonly deadline: string;
  readonly location: string;
  readonly postingArchived: boolean;
  readonly postingSlug: string;
  readonly postingStatus: string;
  readonly remainingSlots: number;
  readonly title: string;
}

export interface SavedSearchView {
  readonly createdAt: string;
  readonly criteria: DiscoveryCriteria;
  readonly key: string;
  readonly name: string;
  readonly updatedAt: string;
}

export interface SavedSearchRenameResult {
  readonly previousName: string;
  readonly search: SavedSearchView;
}

export interface CompanyDirectoryQuery {
  readonly industry: string;
  readonly location: string;
  readonly page: number;
  readonly q: string;
}

export interface CompanyDirectoryItem extends CompanyPublicInfo {
  readonly activeOpenings: number;
}

export interface CompanyDirectoryResult {
  readonly industries: readonly string[];
  readonly items: readonly CompanyDirectoryItem[];
  readonly page: number;
  readonly pageCount: number;
  readonly pageSize: number;
  readonly total: number;
}

export interface CompanyProfileView extends CompanyDirectoryItem {
  readonly openings: readonly DiscoveredPosting[];
}

export interface SavedSearchRecord {
  readonly createdAt: string;
  readonly filters: unknown;
  readonly key: string;
  readonly name: string;
  readonly updatedAt: string;
}

const manilaDateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Asia/Manila",
  year: "numeric",
});

export const philippineDateKey = (now: Date) =>
  manilaDateKeyFormatter.format(now);

export const deadlineIsOpen = (deadline: string, todayKey: string) =>
  todayKey.length === 10
    ? deadline >= todayKey
    : deadline.slice(0, 10) >= todayKey;

const dayNumber = (dateKey: string) => {
  const [year = 0, month = 1, day = 1] = dateKey
    .slice(0, 10)
    .split("-")
    .map(Number);

  return Date.UTC(year, month - 1, day) / 86_400_000;
};

export const daysUntilDate = (value: string, todayKey: string) =>
  dayNumber(value) - dayNumber(todayKey);

const scheduleTimePattern =
  /(?<hour>\d{1,2})(?::(?<minute>\d{2}))?\s*(?<marker>a\.?m\.?|p\.?m\.?|n\.?n\.?|noon)(?![a-z])/giu;

const scheduleTimeValues = (text: string) => {
  const values: number[] = [];
  scheduleTimePattern.lastIndex = 0;
  let match = scheduleTimePattern.exec(text);

  while (match !== null) {
    const hour = Number(match[1] ?? 0);
    const minute = Number(match[2] ?? 0);
    const marker = (match[3] ?? "AM").toUpperCase().replaceAll(".", "");

    if (marker === "NN" || marker === "NOON") {
      values.push(12 * 60 + minute);
    } else {
      const normalizedHour = marker.startsWith("P")
        ? (hour % 12) + 12
        : hour % 12;

      values.push(normalizedHour * 60 + minute);
    }

    match = scheduleTimePattern.exec(text);
  }

  return values;
};

const scheduleHalfDay: ScheduleCategory = "half_day";
const scheduleFullDay: ScheduleCategory = "full_day";
const scheduleOtherCategory: ScheduleCategory = "other";

const scheduleCategoryFromText = (text: string) => {
  const times = scheduleTimeValues(text);

  if (times.length >= 2) {
    const [start] = times;
    const end = times.at(-1);

    if (start !== undefined && end !== undefined) {
      const span = end - start;

      if (span > 0 && span <= 300) {
        return scheduleHalfDay;
      }

      if (span > 300 && span <= 600) {
        return scheduleFullDay;
      }
    }
  }

  if (/half[\s-]?day/iu.test(text)) {
    return scheduleHalfDay;
  }

  if (/full[\s-]?day/iu.test(text)) {
    return scheduleFullDay;
  }

  return scheduleOtherCategory;
};

const scheduleCategoryCache = new Map<string, ScheduleCategory>();

const scheduleCategoryCacheLimit = 1024;

export const scheduleCategoryOf = (
  schedule: string | null | undefined = ""
) => {
  const text = schedule ?? "";
  const cached = scheduleCategoryCache.get(text);

  if (cached !== undefined) {
    return cached;
  }

  const category = scheduleCategoryFromText(text);

  if (scheduleCategoryCache.size >= scheduleCategoryCacheLimit) {
    const oldest = scheduleCategoryCache.keys().next().value;

    if (oldest !== undefined) {
      scheduleCategoryCache.delete(oldest);
    }
  }

  scheduleCategoryCache.set(text, category);

  return category;
};

export const parsePreferredLocations = (value: string | null | undefined) => {
  const text = (value ?? "").trim();

  if (text.length === 0) {
    return [];
  }

  const parts = text
    .split(/[\n;|]+/u)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  return parts.length > 0 ? parts : [text];
};

const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .trim();

const normalizedTextCache = new Map<string, string>();

const normalizedTextCacheLimit = 2048;

const normalizeTextCached = (value: string) => {
  const cached = normalizedTextCache.get(value);

  if (cached !== undefined) {
    return cached;
  }

  const normalized = normalizeText(value);

  if (normalizedTextCache.size >= normalizedTextCacheLimit) {
    const oldest = normalizedTextCache.keys().next().value;

    if (oldest !== undefined) {
      normalizedTextCache.delete(oldest);
    }
  }

  normalizedTextCache.set(value, normalized);

  return normalized;
};

const cityOf = (value: string) => value.split(",")[0]?.trim() ?? value;

const locationMatchesNormalized = (
  place: string,
  preferred: string,
  preferredCity: string
) =>
  place.length > 0 &&
  preferred.length > 0 &&
  (place === preferred ||
    place.includes(preferred) ||
    preferred.includes(place) ||
    (preferredCity.length >= 2 && place.includes(preferredCity)));

export const locationMatchesPreference = (
  location: string,
  preference: string
) => {
  const place = normalizeTextCached(location);
  const preferred = normalizeTextCached(preference);
  const preferredCity = normalizeTextCached(cityOf(preference));

  return locationMatchesNormalized(place, preferred, preferredCity);
};

const skillKey = (value: string) => value.trim().toLowerCase();

const skillSlugKeyCache = new Map<string, string>();

const skillSlugKeyCacheLimit = 2048;

const skillSlugKey = (value: string) => {
  const cached = skillSlugKeyCache.get(value);

  if (cached !== undefined) {
    return cached;
  }

  const key = value.trim().toLowerCase();

  if (skillSlugKeyCache.size >= skillSlugKeyCacheLimit) {
    const oldest = skillSlugKeyCache.keys().next().value;

    if (oldest !== undefined) {
      skillSlugKeyCache.delete(oldest);
    }
  }

  skillSlugKeyCache.set(value, key);

  return key;
};

const ongoingApplicationStatuses = new Set([
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
]);

const priorAttemptStatuses = new Set(["rejected", "withdrawn"]);

type PostingMatchFields = Pick<
  DiscoveryPostingRecord,
  | "eligibleAllPrograms"
  | "branches"
  | "location"
  | "preferredSkills"
  | "programs"
  | "requiredSkills"
>;

interface PreparedProfileSkill {
  readonly key: string;
  readonly name: string;
}

interface PreparedPreference {
  readonly normalized: string;
  readonly normalizedCity: string;
  readonly text: string;
}

interface PreparedProgram {
  readonly abbreviation: string;
  readonly ojtStartYear: number;
  readonly slug: string;
}

interface PreparedSkillSnapshot {
  readonly archived: boolean | undefined;
  readonly name: string;
  readonly slug: string;
}

interface PreparedProfile {
  readonly activeEnrolled: boolean;
  readonly applicationsSnapshot: readonly ApplicationAttempt[];
  readonly bookmarkedSlugs: ReadonlySet<string>;
  readonly bookmarkedSnapshot: readonly string[];
  readonly hasResume: boolean;
  readonly listedSkillKeys: ReadonlySet<string>;
  readonly locationPreferenceCache: Map<string, string | null>;
  readonly ongoingAppBySlug: ReadonlyMap<string, ApplicationAttempt>;
  readonly ongoingPlacement: boolean;
  readonly preferences: readonly PreparedPreference[];
  readonly preferredLocationsSnapshot: readonly string[];
  readonly priorityKeys: ReadonlySet<string>;
  readonly priorAttemptSlugs: ReadonlySet<string>;
  readonly programSkillKeys: ReadonlySet<string>;
  readonly programSnapshot: PreparedProgram | null;
  readonly skillsSnapshot: readonly PreparedSkillSnapshot[];
  readonly uniqueProfileSkills: readonly PreparedProfileSkill[];
  readonly yearLevel: number | null;
}

const prepareProfile = (profile: DiscoveryProfile) => {
  const { program } = profile;

  const programSnapshot =
    program === null
      ? null
      : {
          abbreviation: program.abbreviation,
          ojtStartYear: program.ojtStartYear,
          slug: program.slug,
        };

  const listedSkillKeys = new Set<string>();
  const uniqueProfileSkills: PreparedProfileSkill[] = [];
  const seenProfileSkillKeys = new Set<string>();
  const skillsSnapshot: PreparedSkillSnapshot[] = [];

  for (const skill of profile.skills) {
    skillsSnapshot.push({
      archived: skill.archived,
      name: skill.name,
      slug: skill.slug,
    });

    if (skill.archived === true) {
      continue;
    }

    const key = skillSlugKey(skill.slug);

    listedSkillKeys.add(key);

    if (!seenProfileSkillKeys.has(key)) {
      seenProfileSkillKeys.add(key);
      uniqueProfileSkills.push({ key, name: skill.name });
    }
  }

  const rawProgramSkills =
    program === null ? generalJobSkills : programJobSkills(program.slug);

  const priorityKeys = new Set<string>(rawProgramSkills);
  const programSkillKeys = new Set<string>();

  if (program !== null) {
    for (const skill of rawProgramSkills) {
      programSkillKeys.add(skillSlugKey(skill));
    }
  }

  const preferences = profile.preferredLocations.map((preference) => ({
    normalized: normalizeTextCached(preference),
    normalizedCity: normalizeTextCached(cityOf(preference)),
    text: preference,
  }));

  const bookmarkedSlugs = new Set(profile.bookmarkedPostingSlugs);
  const bookmarkedSnapshot = [...profile.bookmarkedPostingSlugs];
  const ongoingAppBySlug = new Map<string, ApplicationAttempt>();
  const priorAttemptSlugs = new Set<string>();

  const applicationsSnapshot = profile.applications.map((application) => {
    if (
      ongoingApplicationStatuses.has(application.status) &&
      !ongoingAppBySlug.has(application.postingSlug)
    ) {
      ongoingAppBySlug.set(application.postingSlug, application);
    }

    if (priorAttemptStatuses.has(application.status)) {
      priorAttemptSlugs.add(application.postingSlug);
    }

    return {
      postingSlug: application.postingSlug,
      slug: application.slug,
      status: application.status,
    };
  });

  return {
    activeEnrolled: profile.activeEnrolled,
    applicationsSnapshot,
    bookmarkedSlugs,
    bookmarkedSnapshot,
    hasResume: profile.hasResume,
    listedSkillKeys,
    locationPreferenceCache: new Map<string, string | null>(),
    ongoingAppBySlug,
    ongoingPlacement: profile.ongoingPlacement,
    preferences,
    preferredLocationsSnapshot: [...profile.preferredLocations],
    priorityKeys,
    priorAttemptSlugs,
    programSkillKeys,
    programSnapshot,
    skillsSnapshot,
    uniqueProfileSkills,
    yearLevel: profile.yearLevel,
  } satisfies PreparedProfile;
};

const programMatchesSnapshot = (
  program: ProgramRef | null,
  programSnapshot: PreparedProgram | null
) => {
  if (program === null) {
    return programSnapshot === null;
  }

  return (
    programSnapshot !== null &&
    program.abbreviation === programSnapshot.abbreviation &&
    program.ojtStartYear === programSnapshot.ojtStartYear &&
    program.slug === programSnapshot.slug
  );
};

const skillsMatchSnapshot = (
  skills: readonly SkillRef[],
  snapshots: readonly PreparedSkillSnapshot[]
) => {
  if (skills.length !== snapshots.length) {
    return false;
  }

  for (let index = 0; index < snapshots.length; index += 1) {
    const skill = skills[index];
    const saved = snapshots[index];

    if (
      skill === undefined ||
      saved === undefined ||
      skill.archived !== saved.archived ||
      skill.name !== saved.name ||
      skill.slug !== saved.slug
    ) {
      return false;
    }
  }

  return true;
};

const stringsMatchSnapshot = (
  values: readonly string[],
  snapshots: readonly string[]
) => {
  if (values.length !== snapshots.length) {
    return false;
  }

  for (let index = 0; index < snapshots.length; index += 1) {
    if (values[index] !== snapshots[index]) {
      return false;
    }
  }

  return true;
};

const applicationsMatchSnapshot = (
  applications: readonly ApplicationAttempt[],
  snapshots: readonly ApplicationAttempt[]
) => {
  if (applications.length !== snapshots.length) {
    return false;
  }

  for (let index = 0; index < snapshots.length; index += 1) {
    const application = applications[index];
    const saved = snapshots[index];

    if (
      application === undefined ||
      saved === undefined ||
      application.postingSlug !== saved.postingSlug ||
      application.slug !== saved.slug ||
      application.status !== saved.status
    ) {
      return false;
    }
  }

  return true;
};

const profileMatchesPrepared = (
  profile: DiscoveryProfile,
  prepared: PreparedProfile
) => {
  if (
    profile.activeEnrolled !== prepared.activeEnrolled ||
    profile.hasResume !== prepared.hasResume ||
    profile.ongoingPlacement !== prepared.ongoingPlacement ||
    profile.yearLevel !== prepared.yearLevel
  ) {
    return false;
  }

  if (!programMatchesSnapshot(profile.program, prepared.programSnapshot)) {
    return false;
  }

  return (
    skillsMatchSnapshot(profile.skills, prepared.skillsSnapshot) &&
    stringsMatchSnapshot(
      profile.preferredLocations,
      prepared.preferredLocationsSnapshot
    ) &&
    stringsMatchSnapshot(
      profile.bookmarkedPostingSlugs,
      prepared.bookmarkedSnapshot
    ) &&
    applicationsMatchSnapshot(
      profile.applications,
      prepared.applicationsSnapshot
    )
  );
};

const preparedProfiles = new WeakMap<DiscoveryProfile, PreparedProfile>();

const preparedProfileOf = (profile: DiscoveryProfile) => {
  const cached = preparedProfiles.get(profile);

  if (cached !== undefined && profileMatchesPrepared(profile, cached)) {
    return cached;
  }

  const prepared = prepareProfile(profile);

  preparedProfiles.set(profile, prepared);

  return prepared;
};

const matchPreference = (
  place: string,
  preferences: readonly PreparedPreference[]
) => {
  for (const preference of preferences) {
    if (
      locationMatchesNormalized(
        place,
        preference.normalized,
        preference.normalizedCity
      )
    ) {
      return preference.text;
    }
  }

  return null;
};

const branchPreferredLocation = (
  preferences: readonly PreparedPreference[],
  branches: NonNullable<PostingMatchFields["branches"]>
) => {
  const normalizedBranches = branches.map((branch) =>
    branch.accepting === false ? null : normalizeTextCached(branch.address)
  );

  for (const preference of preferences) {
    for (const place of normalizedBranches) {
      if (
        place !== null &&
        locationMatchesNormalized(
          place,
          preference.normalized,
          preference.normalizedCity
        )
      ) {
        return preference.text;
      }
    }
  }

  return null;
};

const preferredLocationOf = (
  prepared: PreparedProfile,
  posting: Pick<PostingMatchFields, "branches" | "location">
) => {
  const { preferences } = prepared;

  if (preferences.length === 0) {
    return null;
  }

  const { branches } = posting;

  if (branches && branches.length > 0) {
    return branchPreferredLocation(preferences, branches);
  }

  const place = normalizeTextCached(posting.location);
  const cached = prepared.locationPreferenceCache.get(place);

  if (cached !== undefined) {
    return cached;
  }

  const matched = matchPreference(place, preferences);

  prepared.locationPreferenceCache.set(place, matched);

  return matched;
};

const postingHasProgram = (programs: readonly ProgramRef[], slug: string) => {
  for (const program of programs) {
    if (program.slug === slug) {
      return true;
    }
  }

  return false;
};

interface SkillScanContext {
  readonly derivedSeenKeys: string[];
  readonly listedSkillKeys: ReadonlySet<string>;
  readonly otherNames: string[];
  readonly priorityKeys: ReadonlySet<string>;
  readonly programMatchedNames: string[];
  readonly programSkillKeys: ReadonlySet<string>;
}

const addDerivedSkill = (
  key: string,
  name: string,
  programSkill: boolean,
  context: SkillScanContext
) => {
  if (context.derivedSeenKeys.includes(key)) {
    return;
  }

  context.derivedSeenKeys.push(key);

  if (programSkill) {
    context.programMatchedNames.push(name);
  } else {
    context.otherNames.push(name);
  }
};

const recordMissingSkill = (
  key: string,
  skill: SkillRef,
  priorityKeys: ReadonlySet<string>,
  missingPriority: SkillRef[],
  missingOther: SkillRef[]
) => {
  if (priorityKeys.has(key)) {
    missingPriority.push(skill);
  } else {
    missingOther.push(skill);
  }
};

const scanPostingSkills = (
  skills: readonly SkillRef[],
  context: SkillScanContext
) => {
  const uniqueKeys: string[] = [];
  const missingPriority: SkillRef[] = [];
  const missingOther: SkillRef[] = [];
  let matchedCount = 0;

  for (const skill of skills) {
    if (skill.archived === true) {
      continue;
    }

    const key = skillSlugKey(skill.slug);
    const newKey = !uniqueKeys.includes(key);

    if (newKey) {
      uniqueKeys.push(key);
    }

    const listed = context.listedSkillKeys.has(key);
    const programSkill = context.programSkillKeys.has(key);

    if (listed || programSkill) {
      matchedCount += 1;
    }

    if (listed) {
      continue;
    }

    addDerivedSkill(key, skill.name, programSkill, context);

    if (newKey) {
      recordMissingSkill(
        key,
        skill,
        context.priorityKeys,
        missingPriority,
        missingOther
      );
    }
  }

  return {
    matchedCount,
    missingOther,
    missingPriority,
    uniqueKeys,
  };
};

const programMatchState = (
  prepared: PreparedProfile,
  posting: PostingMatchFields
) => {
  const { programSnapshot } = prepared;
  const allPrograms = posting.eligibleAllPrograms;

  const slugMatch =
    programSnapshot !== null &&
    !allPrograms &&
    postingHasProgram(posting.programs, programSnapshot.slug);

  const programMatches = programSnapshot !== null && (allPrograms || slugMatch);
  let programReason: MatchReason | null = null;

  if (allPrograms) {
    programReason = { code: "all_programs" };
  } else if (programSnapshot !== null && slugMatch) {
    programReason = {
      code: "program_match",
      program: programSnapshot.abbreviation,
    };
  }

  return { programMatches, programReason };
};

const combineMissingSkills = (
  priority: readonly SkillRef[],
  other: readonly SkillRef[]
) => {
  if (priority.length === 0) {
    return other;
  }

  if (other.length === 0) {
    return priority;
  }

  return [...priority, ...other];
};

const matchSkillScore = (
  requiredCount: number,
  requiredMatched: number,
  preferredCount: number,
  preferredMatched: number
) => {
  const requiredRatio =
    requiredCount === 0 ? 0 : requiredMatched / requiredCount;

  const preferredRatio =
    preferredCount === 0 ? 0 : preferredMatched / preferredCount;

  if (requiredCount > 0 && preferredCount > 0) {
    return requiredRatio * 0.7 + preferredRatio * 0.3;
  }

  if (requiredCount > 0) {
    return requiredRatio;
  }

  if (preferredCount > 0) {
    return preferredRatio;
  }

  return 0;
};

const matchPostingPrepared = (
  prepared: PreparedProfile,
  posting: PostingMatchFields,
  weights: DiscoveryMatchWeights
) => {
  const reasons: MatchReason[] = [];

  const { listedSkillKeys, priorityKeys, programSkillKeys, programSnapshot } =
    prepared;

  const { programMatches, programReason } = programMatchState(
    prepared,
    posting
  );

  if (programReason !== null) {
    reasons.push(programReason);
  }

  const programMatchedNames: string[] = [];
  const otherNames: string[] = [];

  const context = {
    derivedSeenKeys: [],
    listedSkillKeys,
    otherNames,
    priorityKeys,
    programMatchedNames,
    programSkillKeys,
  } satisfies SkillScanContext;

  const requiredScan = scanPostingSkills(posting.requiredSkills, context);
  const preferredScan = scanPostingSkills(posting.preferredSkills, context);
  const matchedSkills: string[] = [];

  for (const skill of prepared.uniqueProfileSkills) {
    if (
      requiredScan.uniqueKeys.includes(skill.key) ||
      preferredScan.uniqueKeys.includes(skill.key)
    ) {
      matchedSkills.push(skill.name);
    }
  }

  if (matchedSkills.length > 0) {
    reasons.push({ code: "matched_skills", skills: matchedSkills });
  }

  if (programMatchedNames.length > 0 && programSnapshot !== null) {
    reasons.push({
      code: "program_job_skills",
      program: programSnapshot.abbreviation,
      skills: programMatchedNames,
    });
  }

  if (otherNames.length > 0) {
    reasons.push({ code: "other_skills", skills: otherNames });
  }

  const preferredLocation = preferredLocationOf(prepared, posting);

  if (preferredLocation !== null) {
    reasons.push({
      code: "preferred_location",
      location: preferredLocation,
    });
  }

  const missingPreferred = combineMissingSkills(
    preferredScan.missingPriority,
    preferredScan.missingOther
  );

  const missingRequired = combineMissingSkills(
    requiredScan.missingPriority,
    requiredScan.missingOther
  );

  const skillScore = matchSkillScore(
    requiredScan.uniqueKeys.length,
    requiredScan.matchedCount,
    preferredScan.uniqueKeys.length,
    preferredScan.matchedCount
  );

  const score =
    weights.program * (programMatches ? 1 : 0) +
    weights.skills * skillScore +
    weights.location * (preferredLocation === null ? 0 : 1);

  return {
    matchedSkills,
    missingSkills: {
      preferred: missingPreferred,
      required: missingRequired,
    },
    otherSkills: otherNames,
    reasons,
    score,
  } satisfies PostingMatching;
};

export const matchPosting = (
  profile: DiscoveryProfile,
  posting: PostingMatchFields,
  weights: DiscoveryMatchWeights = discoveryMatchWeights
) => matchPostingPrepared(preparedProfileOf(profile), posting, weights);

const programMatchesPosting = (
  programSnapshot: PreparedProgram | null,
  posting: Pick<DiscoveryPostingRecord, "eligibleAllPrograms" | "programs">
) =>
  posting.eligibleAllPrograms ||
  (programSnapshot !== null &&
    postingHasProgram(posting.programs, programSnapshot.slug));

const postingProgramLabels = (programs: readonly ProgramRef[]) => {
  let labels = "";
  let first = true;

  for (const program of programs) {
    if (first) {
      labels = program.abbreviation;
      first = false;
    } else {
      labels = `${labels}, ${program.abbreviation}`;
    }
  }

  return labels;
};

const eligibilityStartYear = (
  programSnapshot: PreparedProgram | null,
  programs: readonly ProgramRef[]
) => programSnapshot?.ojtStartYear ?? programs[0]?.ojtStartYear ?? 0;

const eligibilityForPrepared = (
  prepared: PreparedProfile,
  posting: Pick<
    DiscoveryPostingRecord,
    "allowReapply" | "eligibleAllPrograms" | "programs" | "slug"
  >
) => {
  const problems: EligibilityProblem[] = [];
  const { programSnapshot } = prepared;

  if (!prepared.activeEnrolled) {
    problems.push({
      actionHref: "/student/requests",
      code: "not_enrolled",
      facts: eligibilityFacts(),
    });
  }

  if (!programMatchesPosting(programSnapshot, posting)) {
    const postingPrograms = postingProgramLabels(posting.programs);

    problems.push({
      actionHref: "/student/postings?tab=all",
      code: "program_mismatch",
      facts: eligibilityFacts(
        programSnapshot?.abbreviation ?? null,
        postingPrograms
      ),
    });
  }

  const startYear = eligibilityStartYear(programSnapshot, posting.programs);

  if (
    startYear > 0 &&
    prepared.yearLevel !== null &&
    prepared.yearLevel < startYear
  ) {
    problems.push({
      actionHref: "/student/requests",
      code: "below_start_year",
      facts: eligibilityFacts(null, null, startYear, prepared.yearLevel),
    });
  }

  if (prepared.ongoingPlacement) {
    problems.push({
      actionHref: "/student/placement",
      code: "ongoing_placement",
      facts: eligibilityFacts(),
    });
  }

  const ongoingApplication = prepared.ongoingAppBySlug.get(posting.slug);

  if (ongoingApplication !== undefined) {
    problems.push({
      actionHref: `/student/applications/${ongoingApplication.slug}`,
      code: "ongoing_application",
      facts: eligibilityFacts(),
    });
  }

  const priorAttempt = prepared.priorAttemptSlugs.has(posting.slug);

  if (!posting.allowReapply && priorAttempt) {
    problems.push({
      actionHref: "/student/applications",
      code: "reapply_blocked",
      facts: eligibilityFacts(),
    });
  }

  if (!prepared.hasResume) {
    problems.push({
      actionHref: "/student/documents",
      code: "missing_resume",
      facts: eligibilityFacts(),
    });
  }

  return {
    eligible: problems.length === 0,
    problems,
  } satisfies PostingEligibility;
};

export const eligibilityFor = (
  profile: DiscoveryProfile,
  posting: Pick<
    DiscoveryPostingRecord,
    "allowReapply" | "eligibleAllPrograms" | "programs" | "slug"
  >
) => eligibilityForPrepared(preparedProfileOf(profile), posting);

export const profileIsSufficient = (profile: DiscoveryProfile) =>
  profile.program !== null &&
  (profile.skills.length > 0 || profile.preferredLocations.length > 0);

const visibleTextPattern = /\S/u;

export const toDiscoveredPosting = (
  record: DiscoveryPostingRecord,
  profile: DiscoveryProfile,
  weights: DiscoveryMatchWeights = discoveryMatchWeights
) => {
  const prepared = preparedProfileOf(profile);
  const { description } = record;
  const responsibilities = record.responsibilities ?? "";
  const qualifications = record.qualifications ?? "";
  const schedule = record.schedule ?? "";
  let allowanceContext = "";

  if (visibleTextPattern.test(description)) {
    allowanceContext = description;
  }

  if (visibleTextPattern.test(responsibilities)) {
    allowanceContext =
      allowanceContext.length === 0
        ? responsibilities
        : `${allowanceContext} ${responsibilities}`;
  }

  if (visibleTextPattern.test(qualifications)) {
    allowanceContext =
      allowanceContext.length === 0
        ? qualifications
        : `${allowanceContext} ${qualifications}`;
  }

  if (visibleTextPattern.test(schedule)) {
    allowanceContext =
      allowanceContext.length === 0
        ? schedule
        : `${allowanceContext} ${schedule}`;
  }

  return {
    ...record,
    allowanceContext,
    documents: discoveryDocuments,
    eligibility: eligibilityForPrepared(prepared, record),
    matching: matchPostingPrepared(prepared, record, weights),
    saved: prepared.bookmarkedSlugs.has(record.slug),
    scheduleCategory: scheduleCategoryOf(record.schedule),
  } satisfies DiscoveredPosting;
};

export const postingIsVisible = (
  record: Pick<
    DiscoveryPostingRecord,
    "accepting" | "company" | "deadline" | "remainingSlots"
  >,
  todayKey: string
) =>
  record.accepting ??
  (record.company.verified &&
    (todayKey.length === 10
      ? record.deadline >= todayKey
      : record.deadline.slice(0, 10) >= todayKey) &&
    record.remainingSlots > 0);

const matchesKeyword = (item: DiscoveredPosting, keyword: string) => {
  if (keyword.length === 0) {
    return true;
  }

  const haystack = normalizeText(
    [
      item.title,
      item.company.name,
      item.description,
      ...item.requiredSkills.map((skill) => skill.name),
      ...item.preferredSkills.map((skill) => skill.name),
    ].join(" ")
  );

  return haystack.includes(keyword);
};

const matchesLocation = (item: DiscoveredPosting, location: string) =>
  location.length === 0 ||
  (item.branches && item.branches.length > 0
    ? item.branches.some(
        (branch) =>
          branch.accepting !== false &&
          normalizeText(branch.address).includes(location)
      )
    : normalizeText(item.location).includes(location));

const matchesProgram = (item: DiscoveredPosting, program: string) =>
  program === "all" ||
  program.length === 0 ||
  item.eligibleAllPrograms ||
  item.programs.some((candidate) => candidate.slug === program);

const matchesSkills = (
  item: DiscoveredPosting,
  selectedSkills: ReadonlySet<string>
) =>
  selectedSkills.size === 0 ||
  [...item.requiredSkills, ...item.preferredSkills].some((skill) =>
    selectedSkills.has(skillKey(skill.name))
  );

const matchesIndustry = (item: DiscoveredPosting, industry: string) =>
  industry.length === 0 ||
  industry === "all" ||
  normalizeText(item.company.industry) === industry;

const matchesAllowance = (
  item: DiscoveredPosting,
  allowance: AllowanceFilter
) => {
  if (allowance === "paid") {
    return (
      item.allowanceCategory === "with_allowance" ||
      (!item.allowanceCategory &&
        item.allowanceCentavos !== null &&
        item.allowanceCentavos > 0)
    );
  }

  if (allowance === "unpaid") {
    return (
      item.allowanceCategory === "without_allowance" ||
      (!item.allowanceCategory && item.allowanceCentavos === 0)
    );
  }

  return true;
};

const matchesClosing = (
  item: DiscoveredPosting,
  closingLimit: number | null,
  todayKey: string
) =>
  closingLimit === null ||
  daysUntilDate(item.deadline, todayKey) <= closingLimit;

const matchesEligibility = (
  item: DiscoveredPosting,
  eligibility: EligibilityFilter
) => eligibility !== "eligible" || item.eligibility.eligible;

export const filterDiscoveredPostings = (
  items: readonly DiscoveredPosting[],
  query: DiscoveryCriteria,
  todayKey: string
) => {
  const keyword = normalizeText(query.q);
  const location = normalizeText(query.location);
  const industry = normalizeText(query.industry);
  const selectedSkills = new Set(query.skills.map(skillKey));
  const closingLimit = query.closing === "any" ? null : Number(query.closing);

  const broadQuery =
    keyword.length === 0 &&
    location.length === 0 &&
    selectedSkills.size === 0 &&
    (industry.length === 0 || industry === "all") &&
    (query.program === "all" || query.program.length === 0) &&
    query.allowance === "all" &&
    closingLimit === null &&
    query.eligibility === "all";

  if (broadQuery) {
    return items.filter((item) => postingIsVisible(item, todayKey));
  }

  return items.filter(
    (item) =>
      postingIsVisible(item, todayKey) &&
      matchesKeyword(item, keyword) &&
      matchesLocation(item, location) &&
      matchesProgram(item, query.program) &&
      matchesSkills(item, selectedSkills) &&
      matchesIndustry(item, industry) &&
      matchesAllowance(item, query.allowance) &&
      matchesClosing(item, closingLimit, todayKey) &&
      matchesEligibility(item, query.eligibility)
  );
};

const publishedValue = (item: DiscoveredPosting) =>
  item.publishedAt === null ? -Infinity : Date.parse(item.publishedAt);

const compareDeadline = (left: DiscoveredPosting, right: DiscoveredPosting) =>
  left.deadline === right.deadline
    ? 0
    : left.deadline.localeCompare(right.deadline);

const sortByMatch = (
  items: readonly DiscoveredPosting[],
  tab: DiscoveryTab
) => {
  const ranked = items.map((item) => ({
    deadline: item.deadline,
    eligible: tab === "recommended" && item.eligibility.eligible ? 1 : 0,
    item,
    score: item.matching.score,
    slug: item.slug,
  }));

  ranked.sort(
    (left, right) =>
      right.eligible - left.eligible ||
      right.score - left.score ||
      (left.deadline === right.deadline
        ? 0
        : left.deadline.localeCompare(right.deadline)) ||
      (left.slug === right.slug ? 0 : left.slug.localeCompare(right.slug))
  );

  return ranked.map((entry) => entry.item);
};

export const sortDiscoveredPostings = (
  items: readonly DiscoveredPosting[],
  sort: DiscoverySort,
  tab: DiscoveryTab
) => {
  if (tab === "recommended") {
    if (sort === "newest") {
      return items.toSorted(
        (left, right) =>
          Number(right.eligibility.eligible) -
            Number(left.eligibility.eligible) ||
          publishedValue(right) - publishedValue(left) ||
          compareDeadline(left, right)
      );
    }

    if (sort === "closing") {
      return items.toSorted(
        (left, right) =>
          Number(right.eligibility.eligible) -
            Number(left.eligibility.eligible) || compareDeadline(left, right)
      );
    }

    if (sort === "slots") {
      return items.toSorted(
        (left, right) =>
          Number(right.eligibility.eligible) -
            Number(left.eligibility.eligible) ||
          right.remainingSlots - left.remainingSlots ||
          compareDeadline(left, right)
      );
    }

    return sortByMatch(items, tab);
  }

  if (sort === "newest") {
    return items.toSorted(
      (left, right) =>
        publishedValue(right) - publishedValue(left) ||
        compareDeadline(left, right)
    );
  }

  if (sort === "closing") {
    return items.toSorted((left, right) => compareDeadline(left, right));
  }

  if (sort === "slots") {
    return items.toSorted(
      (left, right) =>
        right.remainingSlots - left.remainingSlots ||
        compareDeadline(left, right)
    );
  }

  return sortByMatch(items, tab);
};

export const defaultTabFor = (profileSufficient: boolean) =>
  profileSufficient ? "recommended" : "all";

export const defaultSortFor = (tab: DiscoveryTab) =>
  tab === "recommended" ? "match" : "newest";

export const closedBookmarkReason = "Closed";

const hiddenPostingStatuses = new Set([
  "draft",
  "pending_review",
  "needs_revision",
  "approved",
  "rejected",
  "inactive",
  "archived",
]);

export const bookmarkStateOf = (record: BookmarkRecord, todayKey: string) => {
  if (record.state !== undefined) {
    return record.state;
  }

  if (
    record.postingArchived ||
    record.companyArchived ||
    record.companyStatus !== "verified" ||
    hiddenPostingStatuses.has(record.postingStatus)
  ) {
    return "unavailable";
  }

  if (record.postingStatus === "closed") {
    return "closed";
  }

  if (record.postingStatus !== "published") {
    return "unavailable";
  }

  if (!deadlineIsOpen(record.deadline, todayKey)) {
    return "deadline_passed";
  }

  if (record.remainingSlots <= 0) {
    return "filled";
  }

  return "available";
};

export const bookmarkReasonLabel = (
  state: Exclude<BookmarkAvailabilityState, "available">
) => {
  if (state === "deadline_passed") {
    return "Deadline passed";
  }

  if (state === "closed") {
    return "Closed";
  }

  if (state === "filled") {
    return "Filled";
  }

  return "No longer available";
};

export const companyActiveOpenings = (
  items: readonly DiscoveredPosting[],
  todayKey: string,
  companySlug: string
) =>
  items.filter(
    (item) =>
      item.company.slug === companySlug && postingIsVisible(item, todayKey)
  ).length;

export const normalizeSavedSearchCriteria = (criteria: DiscoveryCriteria) => ({
  ...criteria,
  skills: [...criteria.skills],
  tab: criteria.tab === "companies" ? "all" : criteria.tab,
});
