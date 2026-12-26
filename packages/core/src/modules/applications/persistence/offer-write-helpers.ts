import { randomUUID } from "node:crypto";

import {
  applicationConflictError,
  applicationValidationError,
} from "@core/modules/applications/application/application-errors";
import type { OfferNoticeTarget } from "@core/modules/applications/application/ports/applications-ports";
import type { OfferTargetWarning } from "@core/modules/applications/domain/application";
import {
  buildOfferLetter,
  offerTargetWarningFor,
} from "@core/modules/applications/domain/offer-policy";
import { toBigIntId } from "@core/shared/keys";

import { scheduleOfferReminders } from "./offer-reminder-jobs";
import {
  buildOfferTermsSnapshot,
  offerBranchLocationFor,
} from "./offer-snapshots";
import {
  confirmedPlacementCountForBranch,
  slugOrIdWhere,
  validPendingOfferCountForBranch,
} from "./student-shared";
import type { StudentPostingRecord, TransactionClient } from "./student-shared";

interface IssueOfferInput {
  actorId: string;
  application: {
    branchId: bigint | null;
    id: bigint;
    slug: string;
    status: string;
    student: { email: string; id: bigint; name: string };
  };
  branchId: string | null;
  companyPdfDocumentId: string | null;
  deadline: Date;
  mode: "reissue" | "send";
  now: Date;
  posting: StudentPostingRecord;
  previousOffer: {
    id: bigint;
    slug: string;
    status: string;
    versionNo: number;
  } | null;
  senderNote: string | null;
}

const resolveCompanyPdfFile = async (
  tx: TransactionClient,
  input: { actorId: string; documentId: string | null }
) => {
  if (input.documentId === null || input.documentId.trim().length === 0) {
    return null;
  }

  const actorId = toBigIntId(input.actorId);

  const file = await tx.file.findFirst({
    select: {
      id: true,
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      uploadedById: true,
    },
    where: slugOrIdWhere(input.documentId.trim()),
  });

  if (
    file === null ||
    actorId === null ||
    file.uploadedById !== actorId ||
    file.mimeType !== "application/pdf" ||
    file.scanStatus === "infected"
  ) {
    throw applicationValidationError("offer_pdf_invalid");
  }

  return file;
};

const targetWarningFor = async (
  tx: TransactionClient,
  input: {
    branchId: bigint | null;
    excludeOfferId?: bigint | undefined;
    now: Date;
    posting: StudentPostingRecord;
    target: number;
  }
) => {
  const confirmedPlacements = await confirmedPlacementCountForBranch(tx, {
    branchId: input.branchId,
    postingId: input.posting.id,
  });

  const pendingOffers = await validPendingOfferCountForBranch(tx, {
    branchId: input.branchId,
    excludeOfferId: input.excludeOfferId,
    now: input.now,
    postingId: input.posting.id,
  });

  return offerTargetWarningFor({
    confirmedPlacements,
    pendingOffers,
    proposedOffers: 1,
    target: input.target,
  });
};

const targetForPosting = (
  posting: StudentPostingRecord,
  branch: StudentPostingRecord["branches"][number] | null
) => {
  if (!posting.branchBased) {
    return posting.availableSlots;
  }

  return branch?.target ?? 0;
};

const releaseOfferInputFor = async (
  tx: TransactionClient,
  input: IssueOfferInput
) => {
  const branchSelection = offerBranchLocationFor({
    appliedBranchId: input.application.branchId?.toString() ?? null,
    offeredBranchId: input.branchId,
    posting: input.posting,
  });

  const appliedBranchId = branchSelection.appliedBranch?.id ?? null;
  const offeredBranchId = branchSelection.offeredBranch?.id ?? null;

  const appliedBranchIdText =
    appliedBranchId === null ? null : String(appliedBranchId);

  const offeredBranchIdText =
    offeredBranchId === null ? null : String(offeredBranchId);

  const terms = buildOfferTermsSnapshot({
    appliedBranchId: appliedBranchIdText,
    appliedBranchLocation: branchSelection.appliedLocation,
    deadline: input.deadline,
    issuedAt: input.now,
    offeredBranch: branchSelection.offeredBranch,
    offeredBranchId: offeredBranchIdText,
    offeredLocation: branchSelection.offeredLocation,
    posting: input.posting,
    senderNote: input.senderNote,
  });

  const letter = buildOfferLetter({
    studentName: input.application.student.name,
    terms,
  });

  const companyPdf = await resolveCompanyPdfFile(tx, {
    actorId: input.actorId,
    documentId: input.companyPdfDocumentId,
  });

  const warningInput: Parameters<typeof targetWarningFor>[1] = {
    branchId: offeredBranchId,
    now: input.now,
    posting: input.posting,
    target: targetForPosting(input.posting, branchSelection.offeredBranch),
  };

  if (input.previousOffer !== null) {
    warningInput.excludeOfferId = input.previousOffer.id;
  }

  const targetWarning = await targetWarningFor(tx, warningInput);

  return {
    appliedBranchId,
    companyPdf,
    letter,
    offeredBranchId,
    targetWarning,
    terms,
    versionNo: (input.previousOffer?.versionNo ?? 0) + 1,
  };
};

const offerRecordDataFor = (
  input: IssueOfferInput,
  actorId: bigint,
  details: Awaited<ReturnType<typeof releaseOfferInputFor>>
) => ({
  acceptedBranchId: null,
  alternateBranchConsentAt: null,
  alternateBranchConsentText: details.terms.alternateBranchConsentText,
  applicationId: input.application.id,
  appliedBranchId: details.appliedBranchId,
  companyPdfFileId: details.companyPdf?.id ?? null,
  declineReason: null,
  expiresAt: input.deadline,
  letterSnapshot: details.letter,
  offeredBranchId: details.offeredBranchId,
  offeredById: actorId,
  previousOfferId: input.previousOffer?.id ?? null,
  senderNote: input.senderNote,
  slug: randomUUID(),
  status: "pending" as const,
  termsSnapshot: details.terms,
  versionNo: details.versionNo,
});

export const issueOfferInTransaction = async (
  tx: TransactionClient,
  input: IssueOfferInput
) => {
  const actorId = toBigIntId(input.actorId);

  if (actorId === null) {
    throw applicationValidationError("employer_account_invalid");
  }

  const details = await releaseOfferInputFor(tx, input);

  const created = await tx.offer.create({
    data: offerRecordDataFor(input, actorId, details),
    select: {
      createdAt: true,
      expiresAt: true,
      id: true,
      previousOfferId: true,
      slug: true,
      status: true,
      versionNo: true,
    },
  });

  await tx.application.update({
    data: { status: "offered" },
    where: { id: input.application.id },
  });
  await scheduleOfferReminders(tx, {
    applicationSlug: input.application.slug,
    companyName: input.posting.company.registeredName,
    deadline: input.deadline,
    now: input.now,
    offerId: created.id,
    offerSlug: created.slug,
    recipientEmail: input.application.student.email,
    role: input.posting.positionTitle,
  });

  const noticeTarget: OfferNoticeTarget = {
    applicationSlug: input.application.slug,
    companyName: input.posting.company.registeredName,
    offerSlug: created.slug,
    recipientEmail: input.application.student.email,
    recipientUserId: String(input.application.student.id),
    responseDeadline: input.deadline.toISOString(),
    role: input.posting.positionTitle,
  };

  return {
    mode: input.mode,
    noticeTarget,
    offer: {
      applicationSlug: input.application.slug,
      createdAt: created.createdAt,
      expiresAt: created.expiresAt,
      previousOfferId: input.previousOffer?.slug ?? null,
      slug: created.slug,
      status: created.status,
      targetWarning: details.targetWarning satisfies OfferTargetWarning,
      versionNo: created.versionNo,
    },
    targetWarning: details.targetWarning,
  } satisfies {
    mode: IssueOfferInput["mode"];
    noticeTarget: OfferNoticeTarget;
    offer: {
      applicationSlug: string;
      createdAt: Date;
      expiresAt: Date | null;
      previousOfferId: string | null;
      slug: string;
      status: string;
      targetWarning: OfferTargetWarning;
      versionNo: number;
    };
    targetWarning: OfferTargetWarning;
  };
};

export const requireOfferCompanyPdf = async (
  tx: TransactionClient,
  input: { actorId: string; documentId: string | null; applicationId: bigint }
) => {
  if (input.documentId === null || input.documentId.trim().length === 0) {
    return null;
  }

  const actorId = toBigIntId(input.actorId);

  const file = await tx.file.findFirst({
    select: {
      id: true,
      mimeType: true,
      originalFilename: true,
      scanStatus: true,
      uploadedById: true,
    },
    where: slugOrIdWhere(input.documentId.trim()),
  });

  if (
    file === null ||
    actorId === null ||
    file.uploadedById !== actorId ||
    file.mimeType !== "application/pdf" ||
    file.scanStatus === "infected"
  ) {
    throw applicationValidationError("offer_pdf_invalid");
  }

  return file;
};

export const assertApplicationOfferTransition = (status: string) => {
  if (
    status === "offer_accepted" ||
    status === "rejected" ||
    status === "withdrawn" ||
    status === "closed"
  ) {
    throw applicationConflictError("application_offer_transition_invalid");
  }
};
