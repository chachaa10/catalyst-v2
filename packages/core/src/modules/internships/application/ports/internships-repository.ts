import type { AuditInput } from "@core/modules/audit/audit.public";
import type { InternshipError } from "@core/modules/internships/application/internship-errors";
import type {
  BookmarkRecord,
  CompanyPublicInfo,
  DiscoveryMatchWeights,
  DiscoveryPostingRecord,
  DiscoveryProfile,
  SavedSearchRecord,
} from "@core/modules/internships/domain/discovery";
import type {
  DiscoverySearchOutcome,
  DiscoverySearchQuery,
} from "@core/modules/internships/domain/discovery-search";
import type {
  PostingDetail,
  PostingInput,
  PostingRow,
} from "@core/modules/internships/domain/posting";
import type {
  PostingFacts,
  PostingStatus,
  PostingTakedownCategory,
} from "@core/modules/internships/domain/posting-policy";
import type {
  PostingApplicationRequirement,
  CompanyLocationOption,
} from "@core/modules/internships/domain/publication";
import type { PublicationDraft } from "@core/modules/internships/publication.contract";
import { Context } from "effect";
import type { Effect } from "effect";

export interface PostingWriteInput {
  actorId: string;
  actorRole: string;
  companyId: string;
  input: PostingInput;
  programId: string;
}

export interface ProgramOption {
  code: string;
  id: string;
  name: string;
}

export interface PostingOutcome {
  readonly auditEvents: readonly AuditInput[];
  readonly posting: PostingDetail;
}

export interface PostingRecipient {
  readonly email: string;
  readonly userId: string;
}

export interface PostingTakedownOutcome extends PostingOutcome {
  readonly representativeRecipients: readonly PostingRecipient[];
}

export interface PostingsQuery {
  companyId?: string | null;

  scope?: "all" | "mine";
  userId: string;
  role: string;
  search: string;
  status?: PostingStatus;
}

export interface PublicationTarget {
  actorId: string;
  actorRole: string;
  companyId: string;
  postingId: string;
}

export interface PublicationSchedule {
  companyId: string;
  postingId: string;
  recordVersion: number;
  userId: string;
  at: Date;
}

export interface PostingDeadlineJob {
  readonly id: bigint;
  readonly postingId: bigint;
}

export interface PostingDeadlineOutcome {
  readonly auditEvents: readonly AuditInput[];
  readonly recipients: readonly PostingRecipient[];
  readonly postingId: string;
  readonly message: string;
  readonly title: string;
}

export interface InternshipsRepositoryContract {
  readonly recordTarget: (input: {
    branchId: bigint;
    postingId: bigint;
    confirmedAt: Date;
    count: number;
  }) => Effect.Effect<void, InternshipError>;
  readonly listDueDeadlineJobs: (
    now: Date
  ) => Effect.Effect<PostingDeadlineJob[], InternshipError>;
  readonly processDeadlineJob: (
    input: PostingDeadlineJob & { now: Date }
  ) => Effect.Effect<PostingDeadlineOutcome | null, InternshipError>;
  readonly listPublicationOptions: (companyId: string) => Effect.Effect<
    {
      applicationRequirements: PostingApplicationRequirement[];
      locations: CompanyLocationOption[];
      programs: ProgramOption[];
      skills: { name: string; slug: string }[];
    },
    InternshipError
  >;
  readonly savePublicationDraft: (
    input: Omit<PublicationTarget, "postingId"> & {
      draft: PublicationDraft;
      postingId?: string | undefined;
    }
  ) => Effect.Effect<PostingOutcome, InternshipError>;
  readonly correctPublishedPosting: (
    input: PublicationTarget & {
      deadline: string;
      description: string;
      now: Date;
    }
  ) => Effect.Effect<PostingOutcome, InternshipError>;
  readonly duplicatePosting: (
    input: PublicationTarget
  ) => Effect.Effect<PostingOutcome, InternshipError>;
  readonly deletePostingDraft: (
    input: PublicationTarget
  ) => Effect.Effect<PostingOutcome, InternshipError>;
  readonly lockPublication: (input: {
    companyId: string;
    postingId: string;
  }) => Effect.Effect<
    {
      posting: PostingDetail;
      recordVersion: number;
      scheduledById: string | null;
    },
    InternshipError
  >;
  readonly listDuePublications: (
    now: Date
  ) => Effect.Effect<PublicationSchedule[], InternshipError>;
  readonly setPublicationSchedule: (
    input: PublicationTarget & {
      at: Date | null;
      failure?: string;
      now: Date;
    }
  ) => Effect.Effect<PostingTakedownOutcome, InternshipError>;
  readonly closePosting: (input: {
    actorId: string;
    actorRole: string;
    branchId?: string | undefined;
    companyId: string;
    now: Date;
    postingId: string;
    reason: string;
  }) => Effect.Effect<PostingOutcome, InternshipError>;
  readonly archivePosting: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    now: Date;
    postingId: string;
    reason: string | null;
  }) => Effect.Effect<PostingOutcome, InternshipError>;
  readonly createPosting: (
    input: PostingWriteInput
  ) => Effect.Effect<PostingOutcome, InternshipError>;

  readonly getPostingFacts: (
    id: string
  ) => Effect.Effect<PostingFacts | null, InternshipError>;
  readonly getPosting: (
    id: string
  ) => Effect.Effect<PostingDetail | null, InternshipError>;

  readonly listProgramOptions: Effect.Effect<ProgramOption[], InternshipError>;
  readonly listPostings: (
    query: PostingsQuery
  ) => Effect.Effect<PostingRow[], InternshipError>;
  readonly readDiscoveryProfile: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<DiscoveryProfile, InternshipError>;
  readonly readDiscoveryMatchWeights: Effect.Effect<
    DiscoveryMatchWeights,
    InternshipError
  >;
  readonly searchDiscoveryPostingIds: (input: {
    query: DiscoverySearchQuery;
  }) => Effect.Effect<DiscoverySearchOutcome, InternshipError>;
  readonly listDiscoveryPostings: (input: {
    now: Date;
  }) => Effect.Effect<DiscoveryPostingRecord[], InternshipError>;
  readonly listDiscoveryPrograms: Effect.Effect<
    { label: string; slug: string }[],
    InternshipError
  >;
  readonly listPublicCompanies: Effect.Effect<
    CompanyPublicInfo[],
    InternshipError
  >;
  readonly getPublicCompany: (
    companyId: string
  ) => Effect.Effect<CompanyPublicInfo | null, InternshipError>;
  readonly listBookmarkRecords: (input: {
    now: Date;
    userId: string;
  }) => Effect.Effect<BookmarkRecord[], InternshipError>;
  readonly addBookmark: (input: {
    postingId: string;
    studentId: string;
  }) => Effect.Effect<void, InternshipError>;
  readonly removeBookmark: (input: {
    postingId: string;
    studentId: string;
  }) => Effect.Effect<boolean, InternshipError>;
  readonly listSavedSearches: (input: {
    studentId: string;
  }) => Effect.Effect<SavedSearchRecord[], InternshipError>;
  readonly createSavedSearch: (input: {
    filters: unknown;
    name: string;
    studentId: string;
  }) => Effect.Effect<SavedSearchRecord, InternshipError>;
  readonly updateSavedSearch: (input: {
    filters: unknown;
    key: string;
    name: string;
    studentId: string;
  }) => Effect.Effect<SavedSearchRecord, InternshipError>;
  readonly deleteSavedSearch: (input: {
    key: string;
    studentId: string;
  }) => Effect.Effect<boolean, InternshipError>;
  readonly publishPosting: (input: {
    now: Date;
    actorId: string;
    actorRole: string;
    companyId: string;
    postingId: string;
  }) => Effect.Effect<PostingOutcome, InternshipError>;
  readonly reopenPosting: (input: {
    keepOpen: boolean;
    overrideTarget: boolean;
    actorId: string;
    actorRole: string;
    branchId?: string | undefined;
    companyId: string;
    now: Date;
    postingId: string;
  }) => Effect.Effect<PostingOutcome, InternshipError>;
  readonly requestPostingRepublishReview: (input: {
    actorId: string;
    actorRole: string;
    companyId: string;
    now: Date;
    postingId: string;
  }) => Effect.Effect<PostingOutcome, InternshipError>;
  readonly reviewPostingRepublish: (input: {
    actorId: string;
    actorRole: string;
    decision: "approve" | "return";
    note: string | null;
    now: Date;
    postingId: string;
  }) => Effect.Effect<PostingTakedownOutcome, InternshipError>;
  readonly takeDownPosting: (input: {
    actorId: string;
    actorRole: string;
    category: PostingTakedownCategory;
    explanation: string;
    now: Date;
    postingId: string;
  }) => Effect.Effect<PostingTakedownOutcome, InternshipError>;
  readonly updatePosting: (
    input: PostingWriteInput & { postingId: string }
  ) => Effect.Effect<PostingOutcome, InternshipError>;
}

export class InternshipsRepository extends Context.Service<
  InternshipsRepository,
  InternshipsRepositoryContract
>()("catalyst-v2/internships/InternshipsRepository") {}
