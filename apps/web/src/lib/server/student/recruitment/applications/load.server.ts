import {
  getStudentApplicationDetail,
  getStudentPublicKey,
  listStudentApplications,
} from "@catalyst-v2/core/applications";
import type {
  StudentApplicationDetail,
  StudentApplicationListItem,
} from "@catalyst-v2/core/applications";
import { error } from "@sveltejs/kit";
import { Option, Schema } from "effect";

import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";
import { requireStudent } from "#lib/server/student/session.server.ts";

export type ApplicationTab =
  | "all"
  | "drafts"
  | "active"
  | "interviews"
  | "offers"
  | "history";

export const applicationTabs: readonly ApplicationTab[] = [
  "all",
  "drafts",
  "active",
  "interviews",
  "offers",
  "history",
];

export type ApplicationsCounts = Record<
  Exclude<ApplicationTab, "drafts">,
  number
>;

export type ApplicationsPageData =
  | {
      kind: "error";
      message: string;
      ownerKey: string;
      tab: ApplicationTab;
    }
  | {
      counts: ApplicationsCounts;
      items: StudentApplicationListItem[];
      kind: "ready";
      ownerKey: string;
      tab: ApplicationTab;
    };

export type ApplicationDetailPageData =
  | {
      application: StudentApplicationDetail;
      applicationId: string;
      kind: "ready";
    }
  | {
      applicationId: string;
      kind: "error";
      message: string;
    };

const applicationTabSchema = Schema.Literals(applicationTabs);

const parseTab = (value: string | null) => {
  const decoded = Schema.decodeUnknownOption(applicationTabSchema)(value ?? "");
  const fallbackTab: ApplicationTab = "all";

  return Option.getOrElse(decoded, () => fallbackTab);
};

export const countsFor = (items: StudentApplicationListItem[]) => ({
  active: items.filter((item) =>
    [
      "submitted",
      "under_review",
      "shortlisted",
      "offered",
      "offer_declined",
      "expired",
    ].includes(item.status)
  ).length,
  all: items.length,
  history: items.filter((item) =>
    ["offer_accepted", "rejected", "withdrawn", "closed"].includes(item.status)
  ).length,
  interviews: items.filter((item) => item.interview !== null).length,
  offers: items.filter((item) => item.pendingOfferId !== null).length,
});

export const loadApplicationsPageData = async (
  locals: App.Locals,
  url: URL
) => {
  const actor = await requireStudent(locals);
  const tab = parseTab(url.searchParams.get("tab"));
  const ownerKeyResult = await runServerEffect(getStudentPublicKey({ actor }));

  if (!ownerKeyResult.ok) {
    return {
      kind: "error",
      message: diagnose(ownerKeyResult.error).message,
      ownerKey: "",
      tab,
    } satisfies ApplicationsPageData;
  }

  const ownerKey = ownerKeyResult.value;
  const result = await runServerEffect(listStudentApplications({ actor }));

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
      ownerKey,
      tab,
    } satisfies ApplicationsPageData;
  }

  return {
    counts: countsFor(result.value),
    items: result.value,
    kind: "ready",
    ownerKey,
    tab,
  } satisfies ApplicationsPageData;
};

export const loadApplicationDetailPageData = async (
  locals: App.Locals,
  applicationId: string
) => {
  const actor = await requireStudent(locals);

  const result = await runServerEffect(
    getStudentApplicationDetail({ actor, applicationId })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND") {
      error(404, "Application not found.");
    }

    return {
      applicationId,
      kind: "error",
      message: failure.message,
    } satisfies ApplicationDetailPageData;
  }

  return {
    application: result.value,
    applicationId,
    kind: "ready",
  } satisfies ApplicationDetailPageData;
};
