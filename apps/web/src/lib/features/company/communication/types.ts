import type { RoleHomeAccount } from "#lib/features/role-home/role-home.ts";
import type {
  InboxContextData,
  InboxListData,
  InboxThreadActionData,
  InboxThreadData,
} from "#lib/features/student/communication/types.ts";

export interface RepresentativeInboxPageData {
  account: RoleHomeAccount;
  contexts: InboxContextData[];
  list:
    | { kind: "ready"; value: InboxListData }
    | { kind: "error"; message: string };
  query: {
    category: string;
    q: string;
    view: string;
  };
  startNotice: string | null;
}

export interface RepresentativeInboxThreadPageData {
  account: RoleHomeAccount;
  page:
    | {
        kind: "ready";
        list:
          | { kind: "ready"; value: InboxListData }
          | { kind: "error"; message: string };
        thread: InboxThreadData;
      }
    | { kind: "error"; message: string };
  query: {
    category: string;
    q: string;
    view: string;
  };
  sendNonce: string;
  threadSlug: string;
}

export type RepresentativeInboxThreadActionData = InboxThreadActionData;
