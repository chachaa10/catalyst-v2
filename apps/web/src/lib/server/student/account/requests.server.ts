import { randomUUID } from "node:crypto";

import type { Actor } from "@catalyst-v2/core/identity";
import {
  announcementInquirySchema,
  readAnnouncementInquiryContext,
  startAnnouncementInquiry,
} from "@catalyst-v2/core/notifications";
import {
  correctionRequestFormSchema,
  createAccountCorrection,
  createPlacementRequest,
  listOwnRequests,
  placementRequestFormSchema,
  readNewRequestOptions,
  readRequestDetail,
  withdrawRequest,
} from "@catalyst-v2/core/requests";
import type {
  NewRequestOptions,
  RequestDetail,
  RequestListRead,
} from "@catalyst-v2/core/requests";
import { Schema } from "effect";

import type { AnnouncementInquiryContextData } from "#lib/features/student/account/requests/types.ts";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

import {
  formBoolean,
  formText,
  requestFailure,
} from "./requests/form.server.ts";
import type { RequestWriteOutcome } from "./requests/form.server.ts";

export type RequestsListReadResult =
  | { kind: "error"; message: string }
  | { kind: "ready"; value: RequestListRead };

export type NewRequestReadResult =
  | { kind: "error"; message: string }
  | { kind: "ready"; value: NewRequestOptions };

export type RequestDetailReadResult =
  | { kind: "error"; message: string }
  | { kind: "notFound" }
  | { kind: "ready"; value: RequestDetail }
  | { kind: "redirect"; href: string };

export interface PlacementRequestCreatedData {
  adviserName: string | null;
  companyName: string;
  office: string;
  slug: string;
  typeLabel: string;
}

export interface CorrectionRequestCreatedData {
  fieldLabels: string[];
  slug: string;
}

export interface WithdrawRequestResultData {
  requestKind: "account_correction" | "placement_change";
  slug: string;
  subjectLabel: string;
}

export type AnnouncementInquiryReadResult =
  | { kind: "error"; message: string }
  | { kind: "ready"; value: AnnouncementInquiryContextData };

export interface AnnouncementInquiryCreatedData {
  authorName: string;
  contextLabel: string;
  created: boolean;
  messageId: string;
  slug: string;
  title: string;
}

const placementLabels = {
  acknowledgment: "confirmation",
  category: "reason category",
  effectiveDate: "requested effective date",
  reason: "explanation",
  replacementReadiness: "replacement readiness",
  requestType: "request type",
};

const correctionLabels = {
  birthday: "birthday",
  email: "email address",
  extensionName: "extension name",
  gender: "gender",
  givenName: "given name",
  middleName: "middle name",
  reason: "reason",
  studentId: "student ID",
  surname: "surname",
};

export const readRequestsListPage = async (input: {
  actor: Actor;
  kind: string | null;
  status: string | null;
}) => {
  const result = await runServerEffect(
    listOwnRequests({
      actor: input.actor,
      kind: input.kind,
      status: input.status,
    })
  );

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies RequestsListReadResult;
  }

  return {
    kind: "ready",
    value: result.value,
  } satisfies RequestsListReadResult;
};

export const readNewRequestPage = async (input: { actor: Actor }) => {
  const result = await runServerEffect(
    readNewRequestOptions({ actor: input.actor })
  );

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies NewRequestReadResult;
  }

  return { kind: "ready", value: result.value } satisfies NewRequestReadResult;
};

export const readAnnouncementInquiryPage = async (input: {
  actor: Actor;
  announcementSlug: string;
}) => {
  const result = await runServerEffect(
    readAnnouncementInquiryContext({
      actor: input.actor,
      announcementSlug: input.announcementSlug,
      now: new Date(),
    })
  );

  if (!result.ok) {
    return {
      kind: "error",
      message: diagnose(result.error).message,
    } satisfies AnnouncementInquiryReadResult;
  }

  if (result.value.kind === "unavailable") {
    return {
      kind: "error",
      message: result.value.reason,
    } satisfies AnnouncementInquiryReadResult;
  }

  const { value } = result.value;

  return {
    kind: "ready",
    value: {
      authorName: value.authorName,
      authorRole: value.authorRole,
      contextLabel: value.contextLabel,
      existingThreadSlug: value.existingThreadSlug,
      existingThreadStatus: value.existingThreadStatus,
      recordHref: value.recordHref,
      sendNonce: randomUUID(),
      subjectSlug: value.subjectSlug,
      title: value.title,
    },
  } satisfies AnnouncementInquiryReadResult;
};

export const createAnnouncementInquiryFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const raw = {
    announcementSlug: formText(input.formData, "announcementSlug"),
    body: formText(input.formData, "body"),
    nonce: formText(input.formData, "nonce"),
  };

  const values = { body: raw.body };
  const labels = { announcementSlug: "announcement", body: "message" };

  const decoded = await runServerEffect(
    Schema.decodeEffect(announcementInquirySchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return requestFailure(
      decoded.error,
      "announcement_inquiry",
      labels,
      values
    );
  }

  const result = await runServerEffect(
    startAnnouncementInquiry({
      actor: input.actor,
      announcementSlug: decoded.value.announcementSlug,
      body: decoded.value.body,
      messageNonce: decoded.value.nonce ?? null,
      now: new Date(),
    })
  );

  if (!result.ok) {
    return requestFailure(result.error, "announcement_inquiry", labels, values);
  }

  if (result.value.kind === "unavailable") {
    return {
      failure: {
        error: result.value.reason,
        intent: "announcement_inquiry",
        values,
      },
      ok: false,
      status: 404,
    } satisfies RequestWriteOutcome<AnnouncementInquiryCreatedData>;
  }

  const thread = result.value.value;

  return {
    ok: true,
    value: {
      authorName: thread.authorName,
      contextLabel: thread.contextLabel,
      created: thread.created,
      messageId: thread.messageId,
      slug: thread.slug,
      title: thread.title,
    },
  } satisfies RequestWriteOutcome<AnnouncementInquiryCreatedData>;
};

export const readRequestDetailPage = async (input: {
  actor: Actor;
  slug: string;
}) => {
  const result = await runServerEffect(
    readRequestDetail({ actor: input.actor, slug: input.slug })
  );

  if (!result.ok) {
    const failure = diagnose(result.error);

    if (failure.code === "NOT_FOUND" || failure.code === "FORBIDDEN") {
      return { kind: "notFound" } satisfies RequestDetailReadResult;
    }

    return {
      kind: "error",
      message: failure.message,
    } satisfies RequestDetailReadResult;
  }

  const resolution = result.value;

  if (resolution.kind === "privacy") {
    return {
      kind: "redirect",
      href: "/student/data-requests",
    } satisfies RequestDetailReadResult;
  }

  if (resolution.kind === "concern") {
    return {
      href: `/student/concerns/${encodeURIComponent(resolution.slug)}`,
      kind: "redirect",
    } satisfies RequestDetailReadResult;
  }

  return {
    kind: "ready",
    value: resolution.value,
  } satisfies RequestDetailReadResult;
};

export const createPlacementRequestFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const raw = {
    acknowledgment: formBoolean(input.formData, "acknowledgment"),
    category: formText(input.formData, "category"),
    effectiveDate: formText(input.formData, "effectiveDate"),
    reason: formText(input.formData, "reason"),
    replacementReadiness: formText(input.formData, "replacementReadiness"),
    requestType: formText(input.formData, "requestType"),
  };

  const values = { ...raw };

  const decoded = await runServerEffect(
    Schema.decodeEffect(placementRequestFormSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return requestFailure(decoded.error, "placement", placementLabels, values);
  }

  const result = await runServerEffect(
    createPlacementRequest({ actor: input.actor, draft: decoded.value })
  );

  if (!result.ok) {
    return requestFailure(result.error, "placement", placementLabels, values);
  }

  const created = result.value;

  return {
    ok: true,
    value: {
      adviserName: created.adviserName,
      companyName: created.companyName,
      office:
        created.adviserName === null
          ? "the OJT office"
          : `Adviser ${created.adviserName}`,
      slug: created.slug,
      typeLabel: created.typeLabel,
    },
  } satisfies RequestWriteOutcome<PlacementRequestCreatedData>;
};

export const createCorrectionRequestFromForm = async (input: {
  actor: Actor;
  formData: FormData;
}) => {
  const raw = {
    birthday: formText(input.formData, "birthday"),
    email: formText(input.formData, "email"),
    extensionName: formText(input.formData, "extensionName"),
    gender: formText(input.formData, "gender"),
    givenName: formText(input.formData, "givenName"),
    middleName: formText(input.formData, "middleName"),
    reason: formText(input.formData, "reason"),
    studentId: formText(input.formData, "studentId"),
    surname: formText(input.formData, "surname"),
  };

  const values = { ...raw };

  const decoded = await runServerEffect(
    Schema.decodeEffect(correctionRequestFormSchema, { errors: "all" })(raw)
  );

  if (!decoded.ok) {
    return requestFailure(
      decoded.error,
      "correction",
      correctionLabels,
      values
    );
  }

  const result = await runServerEffect(
    createAccountCorrection({ actor: input.actor, draft: decoded.value })
  );

  if (!result.ok) {
    return requestFailure(result.error, "correction", correctionLabels, values);
  }

  return {
    ok: true,
    value: {
      fieldLabels: result.value.fieldLabels,
      slug: result.value.slug,
    },
  } satisfies RequestWriteOutcome<CorrectionRequestCreatedData>;
};

export const withdrawRequestFromForm = async (input: {
  actor: Actor;
  slug: string;
}) => {
  const result = await runServerEffect(
    withdrawRequest({ actor: input.actor, slug: input.slug })
  );

  if (!result.ok) {
    return requestFailure(result.error, "withdraw");
  }

  return {
    ok: true,
    value: {
      requestKind: result.value.requestKind,
      slug: result.value.slug,
      subjectLabel: result.value.subjectLabel,
    },
  } satisfies RequestWriteOutcome<WithdrawRequestResultData>;
};
