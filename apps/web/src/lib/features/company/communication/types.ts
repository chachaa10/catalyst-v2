import type { RoleHomeAccount } from "#lib/features/role-home/role-home.ts";
import type {
  InboxContextData,
  InboxThreadActionData,
} from "#lib/features/student/communication/types.ts";
import type {
  InboxThreadListRead,
  InboxThreadPageRead,
} from "#lib/server/communication/inbox.server.ts";

export interface RepresentativeInboxPageData {
  account: RoleHomeAccount;
  contexts: InboxContextData[];
  list: InboxThreadListRead;
  query: {
    category: string;
    q: string;
    view: string;
  };
  startNotice: string | null;
}

export interface RepresentativeInboxThreadPageData {
  account: RoleHomeAccount;
  page: Exclude<InboxThreadPageRead, { readonly kind: "notFound" }>;
  query: {
    category: string;
    q: string;
    view: string;
  };
  sendNonce: string;
  threadSlug: string;
}

export type RepresentativeInboxThreadActionData = InboxThreadActionData;
