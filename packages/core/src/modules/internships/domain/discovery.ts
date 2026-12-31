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

export interface DiscoveryMatchWeightValues {
  readonly location?: number | null;
  readonly program?: number | null;
  readonly skills?: number | null;
}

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
  facts: {
    readonly ownProgram?: string | null;
    readonly postingPrograms?: string | null;
    readonly startYear?: number | null;
    readonly yearLevel?: number | null;
  } = {}
) =>
  ({
    ownProgram: facts.ownProgram ?? null,
    postingPrograms: facts.postingPrograms ?? null,
    startYear: facts.startYear ?? null,
    yearLevel: facts.yearLevel ?? null,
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
  deadline.slice(0, 10) >= todayKey;

const dayNumber = (dateKey: string) => {
  const [year = 0, month = 1, day = 1] = dateKey
    .slice(0, 10)
    .split("-")
    .map(Number);

  return Date.UTC(year, month - 1, day) / 86_400_000;
};

export const daysUntilDate = (value: string, todayKey: string) =>
  dayNumber(value) - dayNumber(todayKey);

const scheduleTimeValues = (text: string) =>
  [
    ...text.matchAll(
      /(?<hour>\d{1,2})(?::(?<minute>\d{2}))?\s*(?<marker>a\.?m\.?|p\.?m\.?|n\.?n\.?|noon)(?![a-z])/giu
    ),
  ].map((match) => {
    const hour = Number(match[1] ?? 0);
    const minute = Number(match[2] ?? 0);
    const marker = (match[3] ?? "AM").toUpperCase().replaceAll(".", "");

    if (marker === "NN" || marker === "NOON") {
      return 12 * 60 + minute;
    }

    const normalizedHour = marker.startsWith("P")
      ? (hour % 12) + 12
      : hour % 12;

    return normalizedHour * 60 + minute;
  });

const scheduleHalfDay: ScheduleCategory = "half_day";
const scheduleFullDay: ScheduleCategory = "full_day";
const scheduleOtherCategory: ScheduleCategory = "other";

export const scheduleCategoryOf = (
  schedule: string | null | undefined = ""
) => {
  const text = schedule ?? "";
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

const cityOf = (value: string) => value.split(",")[0]?.trim() ?? value;

export const locationMatchesPreference = (
  location: string,
  preference: string
) => {
  const place = normalizeText(location);
  const preferred = normalizeText(preference);

  if (place.length === 0 || preferred.length === 0) {
    return false;
  }

  const preferredCity = normalizeText(cityOf(preference));

  return (
    place === preferred ||
    place.includes(preferred) ||
    preferred.includes(place) ||
    (preferredCity.length >= 2 && place.includes(preferredCity))
  );
};

const skillKey = (value: string) => value.trim().toLowerCase();

const skillSlugKey = (value: string) => value.trim().toLowerCase();

const activeSkill = (skill: SkillRef) => skill.archived !== true;

const activeSkills = (skills: readonly SkillRef[]) =>
  skills.filter(activeSkill);

const activeSkillKeys = (skills: readonly SkillRef[]) =>
  new Set(activeSkills(skills).map((skill) => skillSlugKey(skill.slug)));

type PostingMatchFields = Pick<
  DiscoveryPostingRecord,
  | "eligibleAllPrograms"
  | "branches"
  | "location"
  | "preferredSkills"
  | "programs"
  | "requiredSkills"
>;

const programMatchReason = (
  profile: DiscoveryProfile,
  posting: PostingMatchFields
) => {
  if (posting.eligibleAllPrograms) {
    return { code: "all_programs" } satisfies MatchReason;
  }

  const { program } = profile;

  if (
    program !== null &&
    posting.programs.some((candidate) => candidate.slug === program.slug)
  ) {
    return {
      code: "program_match",
      program: program.abbreviation,
    } satisfies MatchReason;
  }

  return null;
};

const matchedSkillNames = (
  profileSkills: readonly SkillRef[],
  postingSkills: readonly SkillRef[]
) => {
  const postingKeys = activeSkillKeys(postingSkills);

  const seen = new Set<string>();
  const names: string[] = [];

  for (const skill of activeSkills(profileSkills)) {
    const key = skillSlugKey(skill.slug);

    if (postingKeys.has(key) && !seen.has(key)) {
      seen.add(key);
      names.push(skill.name);
    }
  }

  return names;
};

const programMatchedSkillNames = (
  profileSkills: readonly SkillRef[],
  postingSkills: readonly SkillRef[],
  programSkills: readonly string[]
) => {
  const profileKeys = activeSkillKeys(profileSkills);

  const programKeys = new Set(
    programSkills.map((skill) => skillSlugKey(skill))
  );

  const seen = new Set<string>();
  const names: string[] = [];

  for (const skill of activeSkills(postingSkills)) {
    const key = skillSlugKey(skill.slug);

    if (programKeys.has(key) && !profileKeys.has(key) && !seen.has(key)) {
      seen.add(key);
      names.push(skill.name);
    }
  }

  return names;
};

const otherSkillNames = (
  profileSkills: readonly SkillRef[],
  postingSkills: readonly SkillRef[],
  programSkills: readonly string[]
) => {
  const excludedKeys = new Set([
    ...activeSkillKeys(profileSkills),
    ...programSkills.map((skill) => skillSlugKey(skill)),
  ]);

  const seen = new Set<string>();
  const names: string[] = [];

  for (const skill of activeSkills(postingSkills)) {
    const key = skillSlugKey(skill.slug);

    if (!excludedKeys.has(key) && !seen.has(key)) {
      seen.add(key);
      names.push(skill.name);
    }
  }

  return names;
};

const missingSkillRefs = (
  postingSkills: readonly SkillRef[],
  listedKeys: ReadonlySet<string>,
  priorityKeys: ReadonlySet<string>
) => {
  const seen = new Set<string>();
  const gaps: SkillRef[] = [];

  for (const skill of activeSkills(postingSkills)) {
    const key = skillSlugKey(skill.slug);

    if (!listedKeys.has(key) && !seen.has(key)) {
      seen.add(key);
      gaps.push(skill);
    }
  }

  return gaps.toSorted(
    (left, right) =>
      Number(priorityKeys.has(skillSlugKey(right.slug))) -
      Number(priorityKeys.has(skillSlugKey(left.slug)))
  );
};

const matchedSkillCount = (
  matchedKeys: ReadonlySet<string>,
  postingSkills: readonly SkillRef[]
) =>
  activeSkills(postingSkills).filter((skill) =>
    matchedKeys.has(skillSlugKey(skill.slug))
  ).length;

const skillMatchScore = (
  matchedKeys: ReadonlySet<string>,
  requiredSkills: readonly SkillRef[],
  preferredSkills: readonly SkillRef[]
) => {
  const activeRequired = activeSkills(requiredSkills);
  const activePreferred = activeSkills(preferredSkills);

  const requiredKeys = new Set(
    activeRequired.map((skill) => skillSlugKey(skill.slug))
  );

  const preferredKeys = new Set(
    activePreferred.map((skill) => skillSlugKey(skill.slug))
  );

  const requiredRatio =
    requiredKeys.size === 0
      ? 0
      : matchedSkillCount(matchedKeys, activeRequired) / requiredKeys.size;

  const preferredRatio =
    preferredKeys.size === 0
      ? 0
      : matchedSkillCount(matchedKeys, activePreferred) / preferredKeys.size;

  if (requiredKeys.size > 0 && preferredKeys.size > 0) {
    return requiredRatio * 0.7 + preferredRatio * 0.3;
  }

  if (requiredKeys.size > 0) {
    return requiredRatio;
  }

  if (preferredKeys.size > 0) {
    return preferredRatio;
  }

  return 0;
};

export const matchPosting = (
  profile: DiscoveryProfile,
  posting: PostingMatchFields,
  weights: DiscoveryMatchWeights = discoveryMatchWeights
) => {
  const reasons: MatchReason[] = [];
  const programReason = programMatchReason(profile, posting);

  if (programReason !== null) {
    reasons.push(programReason);
  }

  const postingSkills = [...posting.requiredSkills, ...posting.preferredSkills];

  const programSkills =
    profile.program === null ? [] : programJobSkills(profile.program.slug);

  const listedSkillKeys = activeSkillKeys(profile.skills);

  const matchedSkillSlugs = new Set([
    ...listedSkillKeys,
    ...programSkills.map((skill) => skillSlugKey(skill)),
  ]);

  const matchedSkills = matchedSkillNames(profile.skills, postingSkills);

  const programMatchedSkills = programMatchedSkillNames(
    profile.skills,
    postingSkills,
    programSkills
  );

  const otherSkills = otherSkillNames(
    profile.skills,
    postingSkills,
    programSkills
  );

  if (matchedSkills.length > 0) {
    reasons.push({ code: "matched_skills", skills: matchedSkills });
  }

  if (programMatchedSkills.length > 0 && profile.program !== null) {
    reasons.push({
      code: "program_job_skills",
      program: profile.program.abbreviation,
      skills: programMatchedSkills,
    });
  }

  if (otherSkills.length > 0) {
    reasons.push({ code: "other_skills", skills: otherSkills });
  }

  const preferredLocation = profile.preferredLocations.find((preference) =>
    posting.branches && posting.branches.length > 0
      ? posting.branches.some(
          (branch) =>
            branch.accepting !== false &&
            locationMatchesPreference(branch.address, preference)
        )
      : locationMatchesPreference(posting.location, preference)
  );

  if (preferredLocation !== undefined) {
    reasons.push({
      code: "preferred_location",
      location: preferredLocation,
    });
  }

  const prioritySkills = new Set(
    profile.program === null
      ? generalJobSkills
      : programJobSkills(profile.program.slug)
  );

  const missingSkills = {
    preferred: missingSkillRefs(
      posting.preferredSkills,
      listedSkillKeys,
      prioritySkills
    ),
    required: missingSkillRefs(
      posting.requiredSkills,
      listedSkillKeys,
      prioritySkills
    ),
  };

  const profileProgram = profile.program;

  const programMatches =
    profileProgram !== null &&
    (posting.eligibleAllPrograms ||
      posting.programs.some((program) => program.slug === profileProgram.slug));

  const score =
    weights.program * (programMatches ? 1 : 0) +
    weights.skills *
      skillMatchScore(
        matchedSkillSlugs,
        posting.requiredSkills,
        posting.preferredSkills
      ) +
    weights.location * (preferredLocation === undefined ? 0 : 1);

  return {
    matchedSkills,
    missingSkills,
    otherSkills,
    reasons,
    score,
  } satisfies PostingMatching;
};

const ongoingApplicationStatuses = new Set([
  "submitted",
  "under_review",
  "shortlisted",
  "offered",
]);

const priorAttemptStatuses = new Set(["rejected", "withdrawn"]);

export const eligibilityFor = (
  profile: DiscoveryProfile,
  posting: Pick<
    DiscoveryPostingRecord,
    "allowReapply" | "eligibleAllPrograms" | "programs" | "slug"
  >
) => {
  const problems: EligibilityProblem[] = [];

  if (!profile.activeEnrolled) {
    problems.push({
      actionHref: "/student/requests",
      code: "not_enrolled",
      facts: eligibilityFacts(),
    });
  }

  const profileProgram = profile.program;

  const programMatches =
    posting.eligibleAllPrograms ||
    (profileProgram !== null &&
      posting.programs.some((program) => program.slug === profileProgram.slug));

  if (!programMatches) {
    const postingPrograms = posting.programs
      .map((program) => program.abbreviation)
      .join(", ");

    problems.push({
      actionHref: "/student/postings?tab=all",
      code: "program_mismatch",
      facts: eligibilityFacts({
        ownProgram: profile.program?.abbreviation ?? null,
        postingPrograms,
      }),
    });
  }

  const startYear =
    profile.program?.ojtStartYear ?? posting.programs[0]?.ojtStartYear ?? 0;

  if (
    startYear > 0 &&
    profile.yearLevel !== null &&
    profile.yearLevel < startYear
  ) {
    problems.push({
      actionHref: "/student/requests",
      code: "below_start_year",
      facts: eligibilityFacts({
        startYear,
        yearLevel: profile.yearLevel,
      }),
    });
  }

  if (profile.ongoingPlacement) {
    problems.push({
      actionHref: "/student/placement",
      code: "ongoing_placement",
      facts: eligibilityFacts(),
    });
  }

  const ongoingApplication = profile.applications.find(
    (application) =>
      application.postingSlug === posting.slug &&
      ongoingApplicationStatuses.has(application.status)
  );

  if (ongoingApplication !== undefined) {
    problems.push({
      actionHref: `/student/applications/${ongoingApplication.slug}`,
      code: "ongoing_application",
      facts: eligibilityFacts(),
    });
  }

  const priorAttempt = profile.applications.some(
    (application) =>
      application.postingSlug === posting.slug &&
      priorAttemptStatuses.has(application.status)
  );

  if (!posting.allowReapply && priorAttempt) {
    problems.push({
      actionHref: "/student/applications",
      code: "reapply_blocked",
      facts: eligibilityFacts(),
    });
  }

  if (!profile.hasResume) {
    problems.push({
      actionHref: "/student/documents",
      code: "missing_resume",
      facts: eligibilityFacts(),
    });
  }

  return {
    eligible: problems.length === 0,
    problems,
  };
};

export const profileIsSufficient = (profile: DiscoveryProfile) =>
  profile.program !== null &&
  (profile.skills.length > 0 || profile.preferredLocations.length > 0);

export const toDiscoveredPosting = (
  record: DiscoveryPostingRecord,
  profile: DiscoveryProfile,
  weights: DiscoveryMatchWeights = discoveryMatchWeights
) => {
  const allowanceContext = [
    record.description,
    record.responsibilities ?? "",
    record.qualifications ?? "",
    record.schedule ?? "",
  ]
    .filter((part) => part.trim().length > 0)
    .join(" ");

  return {
    ...record,
    allowanceContext,
    documents: discoveryDocuments,
    eligibility: eligibilityFor(profile, record),
    matching: matchPosting(profile, record, weights),
    saved: profile.bookmarkedPostingSlugs.includes(record.slug),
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
    deadlineIsOpen(record.deadline, todayKey) &&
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

const compareSort = (
  left: DiscoveredPosting,
  right: DiscoveredPosting,
  sort: DiscoverySort
) => {
  if (sort === "newest") {
    return (
      publishedValue(right) - publishedValue(left) ||
      left.deadline.localeCompare(right.deadline)
    );
  }

  if (sort === "closing") {
    return left.deadline.localeCompare(right.deadline);
  }

  if (sort === "slots") {
    return (
      right.remainingSlots - left.remainingSlots ||
      left.deadline.localeCompare(right.deadline)
    );
  }

  return (
    right.matching.score - left.matching.score ||
    left.deadline.localeCompare(right.deadline) ||
    left.slug.localeCompare(right.slug)
  );
};

export const sortDiscoveredPostings = (
  items: readonly DiscoveredPosting[],
  sort: DiscoverySort,
  tab: DiscoveryTab
) =>
  items.toSorted((left, right) => {
    if (tab === "recommended") {
      const eligibleDiff =
        Number(right.eligibility.eligible) - Number(left.eligibility.eligible);

      if (eligibleDiff !== 0) {
        return eligibleDiff;
      }
    }

    return compareSort(left, right, sort);
  });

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
