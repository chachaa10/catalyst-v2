import type { AnnouncementInquiryContextView } from "@catalyst-v2/core/notifications";

import type { RequestFailurePayload } from "#lib/server/student/account/requests/form.server.ts";

export type NewRequestType = "concern" | "correction" | "placement";

export type RequestActionIntent =
  | "announcement_inquiry"
  | "correction"
  | "concern"
  | "placement"
  | "withdraw";

export interface AnnouncementInquiryContextData extends AnnouncementInquiryContextView {
  readonly sendNonce: string;
}

export type RequestActionData = RequestFailurePayload;
