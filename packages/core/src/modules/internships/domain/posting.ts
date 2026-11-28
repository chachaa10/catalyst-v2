import type { PostingStatus, WorkMode } from "./posting-policy";

/** One posting as a list row. */
export interface PostingRow {
  applicationCount: number;
  companyId: string;
  companyName: string;
  /** ISO 8601. */
  applicationDeadline: string;
  filledSlots: number;
  id: string;
  location: string;
  ojtStartYear: number;
  programCode: string;
  slots: number;
  status: PostingStatus;
  title: string;
  workMode: WorkMode;
}

export interface PostingDetail extends PostingRow {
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
  /** The term state. A publication needs an active term. */
  termState: "active" | "closed" | "planned";
}

/** The fields the employer writes on a posting form. */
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
