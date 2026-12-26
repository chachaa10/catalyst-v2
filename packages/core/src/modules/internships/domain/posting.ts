import type {
  PostingStatus,
  PostingTakedownCategory,
  PostingTakedownStatus,
  WorkMode,
} from "./posting-policy";
import type {
  AllowanceCategory,
  PostingApplicationRequirement,
  PostingBranchView,
} from "./publication";

export interface PostingRow {
  applicationCount: number;
  companyAddress: string;
  companyContactName: string;
  companyDescription: string | null;
  companyId: string;
  companyIndustry: string;
  companyName: string;
  companyWebsite: string | null;
  endsAt: string;
  moaEndsAt: string | null;
  moaStatus: string | null;
  ojtTargetMinutes: number | null;
  programName: string;
  skills: string[];
  startsAt: string;
  termCode: string;
  termState: "active" | "closed" | "planned";

  applicationDeadline: string;
  conditions: string | null;
  description: string;
  filledSlots: number;
  id: string;
  location: string;
  ojtStartYear: number;
  programCode: string;
  scheduledAt?: string | null;
  slots: number;
  status: PostingStatus;
  takedownAt: string | null;
  takedownCategory: PostingTakedownCategory | null;
  takedownExplanation: string | null;
  takedownRequestedAt: string | null;
  takedownReviewNote: string | null;
  takedownReviewedAt: string | null;
  takedownStatus: PostingTakedownStatus | null;
  title: string;
  workMode: WorkMode;
}

export interface PostingDetail extends PostingRow {
  archiveReason?: string | null;
  archivedAt?: string | null;
  intakeCutoff?: string;
  publication?:
    | {
        allowanceCategory: AllowanceCategory | null;
        allowReapply: boolean;
        applicationRequirements: readonly PostingApplicationRequirement[];
        branches: readonly PostingBranchView[];
        deadline: string;
        department: string | null;
        eligibleAllPrograms: boolean;
        expectedStart: string;
        failure: string | null;
        programIds: readonly string[];
        responsibilities: string | null;
        skills: readonly {
          name: string;
          slug: string;
          type: "required" | "preferred";
        }[];
        scheduledAt: string | null;
      }
    | undefined;
  closeReason: string | null;
  conditions: string | null;
  description: string;
  endsAt: string;
  location: string;
  programId: string;
  publishedAt: string | null;
  startsAt: string;
  termCode: string;
  termId: string;

  termState: "active" | "closed" | "planned";
}

export interface PostingInput {
  applicationDeadline: string;
  conditions: string | null;
  description: string;
  endsAt: string;
  location: string;
  programId: string;
  slots: number;
  startsAt: string;
  title: string;
  workMode: WorkMode;
}
