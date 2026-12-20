export type NewRequestType = "concern" | "correction" | "placement" | "privacy";

export type RequestActionIntent =
  | "announcement_inquiry"
  | "correction"
  | "concern"
  | "placement"
  | "withdraw";

export interface AnnouncementInquiryContextData {
  authorName: string;
  authorRole: string;
  contextLabel: string;
  existingThreadSlug: string | null;
  existingThreadStatus: string | null;
  recordHref: string;
  sendNonce: string;
  subjectSlug: string;
  title: string;
}

export interface RequestActionData {
  error?: string;
  fieldErrors?: Record<string, string>;
  intent?: string;
  values?: Record<string, string | boolean>;
}
