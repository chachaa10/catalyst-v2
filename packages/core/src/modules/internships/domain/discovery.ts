export const discoveryTabs = ["recommended", "all", "companies"] as const;

export type DiscoveryTab = (typeof discoveryTabs)[number];

export const discoveryPostingTabs = ["recommended", "all"] as const;

export type DiscoveryPostingTab = (typeof discoveryPostingTabs)[number];

export const discoverySorts = [
  "match",
  "newest",
  "closing",
  "slots",
  "allowance",
] as const;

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

export interface DiscoveryMatchWeights {
  readonly location: number;
  readonly program: number;
  readonly skills: number;
}

export interface ProgramRef {
  readonly abbreviation: string;
  readonly name: string;
  readonly ojtStartYear: number;
  readonly slug: string;
}

export interface SkillRef {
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
  readonly allowanceCentavos: number | null;
  readonly allowReapply: boolean;
  readonly capacity: number;
  readonly company: CompanyPublicInfo;
  readonly deadline: string;
  readonly description: string;
  readonly eligibleAllPrograms: boolean;
  readonly expectedStartDate: string | null;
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

export interface EligibilityProblem {
  readonly actionHref: string | null;
  readonly actionLabel: string | null;
  readonly code: EligibilityProblemCode;
  readonly message: string;
  readonly nextStep: string;
}

export interface PostingMatching {
  readonly matchedSkills: readonly string[];
  readonly otherSkills: readonly string[];
  readonly reasons: readonly string[];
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
    label: "Résumé",
    note: "Attach your current résumé when you apply.",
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

type PostingMatchFields = Pick<
  DiscoveryPostingRecord,
  | "eligibleAllPrograms"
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
    return "Open to all programs";
  }

  const { program } = profile;

  if (
    program !== null &&
    posting.programs.some((candidate) => candidate.slug === program.slug)
  ) {
    return `For your ${program.abbreviation} program`;
  }

  return null;
};

const matchedSkillNames = (
  profileSkills: readonly SkillRef[],
  postingSkills: readonly SkillRef[]
) => {
  const postingKeys = new Set(
    postingSkills.map((skill) => skillKey(skill.name))
  );

  const seen = new Set<string>();
  const names: string[] = [];

  for (const skill of profileSkills) {
    const key = skillKey(skill.name);

    if (postingKeys.has(key) && !seen.has(key)) {
      seen.add(key);
      names.push(skill.name);
    }
  }

  return names;
};

const otherSkillNames = (
  profileSkills: readonly SkillRef[],
  postingSkills: readonly SkillRef[]
) => {
  const profileKeys = new Set(
    profileSkills.map((skill) => skillKey(skill.name))
  );

  const seen = new Set<string>();
  const names: string[] = [];

  for (const skill of postingSkills) {
    const key = skillKey(skill.name);

    if (!profileKeys.has(key) && !seen.has(key)) {
      seen.add(key);
      names.push(skill.name);
    }
  }

  return names;
};

const matchedSkillCount = (
  profileSkills: readonly SkillRef[],
  postingSkills: readonly SkillRef[]
) => {
  const profileKeys = new Set(
    profileSkills.map((skill) => skillKey(skill.name))
  );

  return postingSkills.filter((skill) => profileKeys.has(skillKey(skill.name)))
    .length;
};

const skillMatchScore = (
  profileSkills: readonly SkillRef[],
  requiredSkills: readonly SkillRef[],
  preferredSkills: readonly SkillRef[]
) => {
  const requiredKeys = new Set(
    requiredSkills.map((skill) => skillKey(skill.name))
  );

  const preferredKeys = new Set(
    preferredSkills.map((skill) => skillKey(skill.name))
  );

  const requiredRatio =
    requiredKeys.size === 0
      ? 0
      : matchedSkillCount(profileSkills, requiredSkills) / requiredKeys.size;

  const preferredRatio =
    preferredKeys.size === 0
      ? 0
      : matchedSkillCount(profileSkills, preferredSkills) / preferredKeys.size;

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
  const reasons: string[] = [];
  const programReason = programMatchReason(profile, posting);

  if (programReason !== null) {
    reasons.push(programReason);
  }

  const postingSkills = [...posting.requiredSkills, ...posting.preferredSkills];

  const matchedSkills = matchedSkillNames(profile.skills, postingSkills);
  const otherSkills = otherSkillNames(profile.skills, postingSkills);

  if (matchedSkills.length > 0) {
    reasons.push(`Matches your skills: ${matchedSkills.join(", ")}`);
  }

  if (otherSkills.length > 0) {
    reasons.push(`Other skills mentioned: ${otherSkills.join(", ")}`);
  }

  const preferredLocation = profile.preferredLocations.find((preference) =>
    locationMatchesPreference(posting.location, preference)
  );

  if (preferredLocation !== undefined) {
    reasons.push(`In your preferred location: ${preferredLocation}`);
  }

  const profileProgram = profile.program;

  const programMatches =
    profileProgram !== null &&
    (posting.eligibleAllPrograms ||
      posting.programs.some((program) => program.slug === profileProgram.slug));

  const score =
    weights.program * (programMatches ? 1 : 0) +
    weights.skills *
      skillMatchScore(
        profile.skills,
        posting.requiredSkills,
        posting.preferredSkills
      ) +
    weights.location * (preferredLocation === undefined ? 0 : 1);

  return {
    matchedSkills,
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
      actionLabel: "Get help",
      code: "not_enrolled",
      message: "You are not enrolled in the active academic term.",
      nextStep:
        "Contact your registrar or adviser so your enrollment is updated before you apply.",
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

    const ownProgram = profile.program?.abbreviation ?? "not set";

    problems.push({
      actionHref: "/student/postings?tab=all",
      actionLabel: "Browse all internships",
      code: "program_mismatch",
      message: `This posting is for ${postingPrograms.length > 0 ? postingPrograms : "another program"}. Your program is ${ownProgram}.`,
      nextStep: "Look for openings that accept your program.",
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
      actionLabel: "Talk to your adviser",
      code: "below_start_year",
      message: `This posting needs year ${startYear} or higher. You are in year ${profile.yearLevel}.`,
      nextStep: "Ask your adviser when your OJT placement can start.",
    });
  }

  if (profile.ongoingPlacement) {
    problems.push({
      actionHref: "/student/placement",
      actionLabel: "View my placement",
      code: "ongoing_placement",
      message: "You already have an ongoing placement.",
      nextStep:
        "New applications are blocked while a placement is ongoing. Contact your adviser if it needs to change.",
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
      actionLabel: "Open application",
      code: "ongoing_application",
      message: "You already have an ongoing application for this posting.",
      nextStep: "Track the next step in My applications.",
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
      actionLabel: "View application history",
      code: "reapply_blocked",
      message:
        "This employer does not accept new applications after a rejected or withdrawn attempt.",
      nextStep:
        "Check your application history or look for another internship.",
    });
  }

  if (!profile.hasResume) {
    problems.push({
      actionHref: "/student/documents",
      actionLabel: "Upload résumé",
      code: "missing_resume",
      message: "You have no résumé on file yet.",
      nextStep: "Upload your résumé in your documents before you apply.",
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
  profile: DiscoveryProfile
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
    matching: matchPosting(profile, record),
    saved: profile.bookmarkedPostingSlugs.includes(record.slug),
    scheduleCategory: scheduleCategoryOf(record.schedule),
  } satisfies DiscoveredPosting;
};

export const postingIsVisible = (
  record: Pick<
    DiscoveryPostingRecord,
    "company" | "deadline" | "remainingSlots"
  >,
  todayKey: string
) =>
  record.company.verified &&
  deadlineIsOpen(record.deadline, todayKey) &&
  record.remainingSlots > 0;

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
  location.length === 0 || normalizeText(item.location).includes(location);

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
    return item.allowanceCentavos !== null && item.allowanceCentavos > 0;
  }

  if (allowance === "unpaid") {
    return item.allowanceCentavos === 0;
  }

  return true;
};

const matchesSchedule = (item: DiscoveredPosting, schedule: ScheduleFilter) =>
  schedule === "all" || item.scheduleCategory === schedule;

const matchesClosing = (
  item: DiscoveredPosting,
  closingLimit: number | null,
  todayKey: string
) =>
  closingLimit === null ||
  daysUntilDate(item.deadline, todayKey) <= closingLimit;

const matchesStartFrom = (item: DiscoveredPosting, startFrom: string) =>
  startFrom.length === 0 ||
  (item.expectedStartDate !== null &&
    item.expectedStartDate.slice(0, 10) >= startFrom);

const matchesStartTo = (item: DiscoveredPosting, startTo: string) =>
  startTo.length === 0 ||
  (item.expectedStartDate !== null &&
    item.expectedStartDate.slice(0, 10) <= startTo);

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
      matchesSchedule(item, query.schedule) &&
      matchesClosing(item, closingLimit, todayKey) &&
      matchesStartFrom(item, query.startFrom) &&
      matchesStartTo(item, query.startTo) &&
      matchesEligibility(item, query.eligibility)
  );
};

const publishedValue = (item: DiscoveredPosting) =>
  item.publishedAt === null ? -Infinity : Date.parse(item.publishedAt);

const allowancePeriodOf = (text: string) => {
  if (/\bper\s+day\b|\bdaily\b|\bper\s+duty\s+day\b/iu.test(text)) {
    return "day";
  }

  if (/\bper\s+hour\b|\bhourly\b/iu.test(text)) {
    return "hour";
  }

  if (/\bper\s+week\b|\bweekly\b/iu.test(text)) {
    return "week";
  }

  if (/\bper\s+month\b|\bmonthly\b/iu.test(text)) {
    return "month";
  }

  return null;
};

const dailyAllowanceValue = (item: DiscoveredPosting) => {
  if (item.allowanceCentavos === null) {
    return null;
  }

  if (item.allowanceCentavos === 0) {
    return 0;
  }

  const period = allowancePeriodOf(item.allowanceContext);

  if (period === "day") {
    return item.allowanceCentavos;
  }

  if (period === "hour") {
    return item.allowanceCentavos * 8;
  }

  if (period === "week") {
    return item.allowanceCentavos / 6;
  }

  if (period === "month") {
    return item.allowanceCentavos / 30;
  }

  return null;
};

const compareAllowance = (
  left: DiscoveredPosting,
  right: DiscoveredPosting
) => {
  const leftDaily = dailyAllowanceValue(left);
  const rightDaily = dailyAllowanceValue(right);
  const leftOrdered = leftDaily !== null;
  const rightOrdered = rightDaily !== null;

  if (leftOrdered !== rightOrdered) {
    return leftOrdered ? -1 : 1;
  }

  let diff = 0;

  if (leftOrdered && rightOrdered) {
    diff = (rightDaily ?? 0) - (leftDaily ?? 0);
  } else {
    const leftRaw = left.allowanceCentavos ?? -1;
    const rightRaw = right.allowanceCentavos ?? -1;
    diff = rightRaw - leftRaw;
  }

  if (diff !== 0) {
    return diff;
  }

  return (
    left.deadline.localeCompare(right.deadline) ||
    left.slug.localeCompare(right.slug)
  );
};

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

  if (sort === "allowance") {
    return compareAllowance(left, right);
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
