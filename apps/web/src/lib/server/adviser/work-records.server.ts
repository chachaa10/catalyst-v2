import type { Actor } from "@catalyst-v2/core/identity";
import type {
  MoaCoverageListRow,
  MoaCoverageRow,
  MoaProposalListRow,
  MoaProposalRow,
  OvertimeAuthorizationRow,
  PlacementCreditSummary,
  PlacementHoldRow,
  TimeRecordRowView,
  WarQueueRow,
  WorkPlacementSummary,
} from "@catalyst-v2/core/ojt-records";
import {
  listMoaCoverages,
  listMoaProposals,
  listOvertimeAuthorizations,
  listPlacementHolds,
  listPlacementTimeRecords,
  listSharedMoaCoverages,
  listWarQueue,
  readAdviserWorkSummaries,
  workPageSchema,
  readPlacementWorkSummary,
  readRepresentativeInternSummaries,
} from "@catalyst-v2/core/ojt-records";
import {
  listOjtTemplates,
  ojtTemplateKinds,
  ojtTemplateLabels,
  readSectionContexts,
} from "@catalyst-v2/core/placements";
import type { RequirementListItemView } from "@catalyst-v2/core/requirements";
import { listAdviserRequirements } from "@catalyst-v2/core/requirements";
import { Option, Schema } from "effect";

import {
  holdSourceLabel,
  holdStatusLabel,
  moaProposalKindLabel,
  moaProposalStatusOf,
  overtimeStatusOf,
  placementStatusOf,
  requirementModeLabel,
  requirementStatusLabel,
  requirementStatusTone,
  templateDisplayLabel,
  timeRecordStatusOf,
  warStatusOf,
} from "#lib/features/adviser/work-records.ts";
import type {
  AdviserCreditSummaryView,
  AdviserHoldView,
  AdviserMoaCoverageView,
  AdviserMoaProposalView,
  AdviserOvertimeView,
  AdviserPlacementHeaderView,
  AdviserPlacementListRow,
  AdviserPlacementSummaryView,
  AdviserRequirementView,
  AdviserSharedCoverageRow,
  AdviserTemplateRow,
  AdviserTimeRecordView,
  AdviserWarRow,
  RepresentativePlacementRow,
} from "#lib/features/adviser/work-records.ts";
import { toManilaDateInput } from "#lib/features/ojt/manila.js";
import { runServerEffect } from "#lib/server/effect-result.server.ts";
import { diagnose } from "#lib/server/error-message.server.ts";

const emptyPlacementRows: AdviserPlacementListRow[] = [];
const emptySharedCoverages: AdviserSharedCoverageRow[] = [];
const emptyCoverages: AdviserMoaCoverageView[] = [];
const emptyHolds: AdviserHoldView[] = [];
const emptyProposals: AdviserMoaProposalView[] = [];
const emptyOvertime: AdviserOvertimeView[] = [];
const emptyRequirements: AdviserRequirementView[] = [];
const emptyTimeRecords: AdviserTimeRecordView[] = [];
const emptyWarRows: AdviserWarRow[] = [];
const emptyTemplates: AdviserTemplateRow[] = [];
const emptyRepresentativeRows: RepresentativePlacementRow[] = [];
const emptyTemplateKinds: { label: string; value: string }[] = [];

const emptySections: {
  label: string;
  studentCount: number;
  value: string;
}[] = [];

const emptyVariants: { label: string; value: string }[] = [];

const mapCredit = (credit: PlacementCreditSummary) => {
  const result: AdviserCreditSummaryView = {
    actualMinutes: credit.actualRenderedMinutes,
    excessMinutes: credit.excessMinutes,
    progressPercent: credit.progressPercent,
    authorizedOvertimeMinutes: credit.authorizedOvertimeMinutes,
    creditWithheldMinutes: credit.creditWithheldMinutes,
    officialMinutes: credit.officialMinutes,
    pendingOvertimeMinutes: credit.pendingOvertimeMinutes,
    remainingMinutes: credit.remainingMinutes,
    verifiedMinutes: credit.verifiedMinutes,
  };

  return result;
};

const mapPlacementHeader = (placement: WorkPlacementSummary) => {
  const status = placementStatusOf(placement.status);

  const result: AdviserPlacementHeaderView = {
    companyName: placement.companyName,
    officialStartDate: placement.officialStartDate,
    positionTitle: placement.positionTitle,
    programName: placement.programName,
    statusLabel: status.label,
    studentName: placement.studentName,
  };

  return result;
};

const mapPlacementListRow = (
  placement: WorkPlacementSummary,
  credit: PlacementCreditSummary
) => {
  const status = placementStatusOf(placement.status);

  const result: AdviserPlacementListRow = {
    pendingCompletion: placement.status === "pending_completion_review",
    companyName: placement.companyName,
    officialMinutes: credit.officialMinutes,
    officialStartDate: placement.officialStartDate,
    pendingOvertimeMinutes: credit.pendingOvertimeMinutes,
    remainingMinutes: credit.remainingMinutes,
    slug: placement.slug,
    statusLabel: status.label,
    studentName: placement.studentName,
    targetMinutes: credit.targetMinutes,
  };

  return result;
};

const mapCoverage = (row: MoaCoverageRow) => {
  const result: AdviserMoaCoverageView = {
    agreementReference: row.agreementReference,
    coveredFrom: row.coveredFrom,
    coveredUntil: row.coveredUntil,
    coveredWorkplace: row.coveredWorkplace,
    key: row.slug,
    notarized: row.notarized,
    notes: row.notes,
    statusLabel: row.isActive ? "Active" : "Inactive",
  };

  return result;
};

const fullCoverageRows = (rows: readonly MoaCoverageListRow[]) =>
  rows.filter((row): row is MoaCoverageRow => "notes" in row);

const fullProposalRows = (rows: readonly MoaProposalListRow[]) =>
  rows.filter((row): row is MoaProposalRow => "terms" in row);

const mapHold = (row: PlacementHoldRow) => {
  const result: AdviserHoldView = {
    endsOn: row.endsOn,
    isActive: row.status === "active",
    key: row.slug,
    reason: row.reason,
    releaseReason: row.releaseReason,
    sourceKey: row.source,
    sourceLabel: holdSourceLabel(row.source),
    startsOn: row.startsOn,
    statusLabel: holdStatusLabel(row.status),
  };

  return result;
};

const mapOvertime = (row: OvertimeAuthorizationRow) => {
  const status = overtimeStatusOf(row.status);

  const result: AdviserOvertimeView = {
    conditions: row.conditions,
    coveredFrom: row.coveredFrom,
    coveredUntil: row.coveredUntil,
    decidedAt: row.decidedAt,
    decidedByName: row.decidedByName,
    decisionReason: row.decisionReason,
    documentFileName: row.documentFileName,
    key: row.slug,
    maxMinutes: row.maxMinutes,
    statusKey: status.key,
    statusLabel: status.label,
    submittedAt: row.submittedAt,
  };

  return result;
};

const mapTimeRecord = (row: TimeRecordRowView) => {
  const status = timeRecordStatusOf(row.status);

  return {
    breakMinutes: row.breakMinutes,
    canReview: row.status !== "voided",
    excessMinutes: row.excessMinutes,
    key: row.slug,
    renderedMinutes: row.renderedMinutes,
    reviewReason: row.reviewReason,
    reviewedAt: row.reviewedAt,
    statusLabel: status.label,
    timeIn: row.timeIn,
    timeOut: row.timeOut,
    workDate: row.workDate,
  } satisfies AdviserTimeRecordView;
};

const mapRequirement = (item: RequirementListItemView) => {
  const result: AdviserRequirementView = {
    canRecordReceipt:
      item.submissionMode === "physical" ||
      item.submissionMode === "both" ||
      item.submissionMode === "either",
    canReview:
      item.statusKey === "submitted" || item.statusKey === "under_review",
    late: item.late,
    name: item.name,
    slug: item.slug,
    statusLabel: requirementStatusLabel(item.statusKey),
    statusTone: requirementStatusTone(item.statusKey),
    submissionMode: item.submissionMode,
    submissionModeLabel: requirementModeLabel(item.submissionMode),
  };

  return result;
};

const mapMoaProposal = (row: MoaProposalRow) => {
  const status = moaProposalStatusOf(row.status);

  const result: AdviserMoaProposalView = {
    agreementReference: row.agreementReference,
    createdAt: row.createdAt,
    hasDocument: row.documentId !== null,
    key: row.slug,
    kindKey: row.kind,
    kindLabel: moaProposalKindLabel(row.kind),
    reviewReason: row.reviewReason,
    reviewedAt: row.reviewedAt,
    reviewedByName: row.reviewedByName,
    statusKey: status.key,
    statusLabel: status.label,
    terms: row.terms,
  };

  return result;
};

const mapWarRow = (row: WarQueueRow) => {
  const status = warStatusOf(row.status);
  const weekStart = toManilaDateInput(row.weekStart);

  const result: AdviserWarRow = {
    canReopen: status.key === "in_review" || status.key === "recorded",
    id: row.id,
    placementSlug: row.placementId,
    revision: row.revision,
    statusLabel: status.label,
    studentName: row.studentName,
    submittedAt: row.submittedAt,
    weekStart,
  };

  return result;
};

interface TemplateListRow {
  document: { fileName: string; sizeBytes: number };
  instructions: string;
  kind: string;
  label: string;
  publishedAt: string;
  variant: string | null;
  version: number;
}

const templateDownloadHref = (kind: string, variant: string | null) =>
  variant === null
    ? `/adviser/templates/file/${kind}`
    : `/adviser/templates/file/${kind}?variant=${encodeURIComponent(variant)}`;

const mapTemplate = (row: TemplateListRow) => {
  const result: AdviserTemplateRow = {
    downloadHref: templateDownloadHref(row.kind, row.variant),
    fileName: row.document.fileName,
    instructions: row.instructions,
    kind: row.kind,
    label: templateDisplayLabel(row.label, row.variant),
    publishedAt: row.publishedAt,
    sizeBytes: row.document.sizeBytes,
    variant: row.variant,
    version: row.version,
  };

  return result;
};

const pageSize = 20;

const pageRequest = (url: URL, key: string) => {
  const page = Option.getOrElse(
    Schema.decodeUnknownOption(workPageSchema)(url.searchParams.get(key)),
    () => 1
  );

  const link = (number: number) => {
    const search = new URLSearchParams(url.search);
    search.set(key, String(number));

    return `?${search.toString()}`;
  };

  return {
    query: { limit: pageSize + 1, offset: (page - 1) * pageSize },
    links: (length: number) => ({
      previous: page > 1 ? link(page - 1) : null,
      next: length > pageSize ? link(page + 1) : null,
      page,
    }),
  };
};

export const loadAdviserPlacements = async (actor: Actor, url: URL) => {
  const students = pageRequest(url, "page");
  const agreements = pageRequest(url, "agreements");

  const [result, sharedResult] = await Promise.all([
    runServerEffect(readAdviserWorkSummaries({ actor, ...students.query })),
    runServerEffect(listSharedMoaCoverages({ actor, ...agreements.query })),
  ]);

  if (!result.ok) {
    return {
      error: diagnose(result.error).message,
      rows: emptyPlacementRows,
      sharedCoverages: emptySharedCoverages,
    };
  }

  const rows = result.value
    .slice(0, pageSize)
    .map((row) => mapPlacementListRow(row.placement, row.credit));

  if (!sharedResult.ok) {
    return {
      error: diagnose(sharedResult.error).message,
      rows,
      sharedCoverages: emptySharedCoverages,
    };
  }

  const sharedCoverages: AdviserSharedCoverageRow[] = sharedResult.value
    .slice(0, pageSize)
    .map((row) => ({
      slug: row.slug,
      agreementReference: row.agreementReference,
      companyName: row.companyName,
      coveredFrom: row.coveredFrom,
      coveredUntil: row.coveredUntil,
      coveredWorkplace: row.coveredWorkplace,
      notarized: row.notarized,
      notes: row.notes,
      statusLabel: row.status === "active" ? "Active" : "Inactive",
      verifiedByName: row.verifiedByName,
    }));

  return {
    error: null,
    rows,
    sharedCoverages,
    students: students.links(result.value.length),
    agreements: agreements.links(sharedResult.value.length),
  };
};

const workspaceFailure = (cause: unknown) => ({
  certificate: null,
  coverages: emptyCoverages,
  error: diagnose(cause).message,
  holds: emptyHolds,
  moaProposals: emptyProposals,
  overtime: emptyOvertime,
  requirements: emptyRequirements,
  summary: null,
  timeRecords: emptyTimeRecords,
});

export const loadAdviserWorkspace = async (input: {
  actor: Actor;
  placementId: string;
}) => {
  const [
    summaryResult,
    requirementsResult,
    coveragesResult,
    holdsResult,
    overtimeResult,
    proposalsResult,
    timeRecordsResult,
  ] = await Promise.all([
    runServerEffect(
      readPlacementWorkSummary({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
    runServerEffect(
      listAdviserRequirements({
        actor: input.actor,
        placementSlug: input.placementId,
      })
    ),
    runServerEffect(
      listMoaCoverages({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
    runServerEffect(
      listPlacementHolds({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
    runServerEffect(
      listOvertimeAuthorizations({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
    runServerEffect(
      listMoaProposals({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
    runServerEffect(
      listPlacementTimeRecords({
        actor: input.actor,
        placementId: input.placementId,
      })
    ),
  ]);

  if (!summaryResult.ok) {
    return workspaceFailure(summaryResult.error);
  }

  if (!requirementsResult.ok) {
    return workspaceFailure(requirementsResult.error);
  }

  if (!coveragesResult.ok) {
    return workspaceFailure(coveragesResult.error);
  }

  if (!holdsResult.ok) {
    return workspaceFailure(holdsResult.error);
  }

  if (!overtimeResult.ok) {
    return workspaceFailure(overtimeResult.error);
  }

  if (!proposalsResult.ok) {
    return workspaceFailure(proposalsResult.error);
  }

  if (!timeRecordsResult.ok) {
    return workspaceFailure(timeRecordsResult.error);
  }

  const summary: AdviserPlacementSummaryView = {
    blockedReason: summaryResult.value.blockedReason,
    canRecord: summaryResult.value.canRecord,
    credit: mapCredit(summaryResult.value.credit),
    placement: mapPlacementHeader(summaryResult.value.placement),
  };

  const requirements =
    requirementsResult.value === null
      ? emptyRequirements
      : requirementsResult.value.view.groups.flatMap((group) =>
          group.items.map((item) => mapRequirement(item))
        );

  return {
    certificate: summaryResult.value.certificate,
    coverages: fullCoverageRows(coveragesResult.value).map(mapCoverage),
    error: null,
    holds: holdsResult.value.map(mapHold),
    moaProposals: fullProposalRows(proposalsResult.value).map(mapMoaProposal),
    overtime: overtimeResult.value.map(mapOvertime),
    requirements,
    summary,
    timeRecords: timeRecordsResult.value.map(mapTimeRecord),
  };
};

export const loadAdviserWarQueue = async (actor: Actor) => {
  const result = await runServerEffect(listWarQueue({ actor }));

  if (!result.ok) {
    return {
      error: diagnose(result.error).message,
      rows: emptyWarRows,
    };
  }

  return {
    error: null,
    rows: result.value.map(mapWarRow),
  };
};

export const loadAdviserTemplates = async (actor: Actor) => {
  const [templatesResult, sectionsResult] = await Promise.all([
    runServerEffect(listOjtTemplates({ actor })),
    runServerEffect(readSectionContexts({ actor })),
  ]);

  if (!templatesResult.ok) {
    return {
      error: diagnose(templatesResult.error).message,
      kinds: emptyTemplateKinds,
      sections: emptySections,
      templates: emptyTemplates,
      variants: emptyVariants,
    };
  }

  const templates = templatesResult.value.map(mapTemplate);

  if (!sectionsResult.ok) {
    return {
      error: diagnose(sectionsResult.error).message,
      kinds: emptyTemplateKinds,
      sections: emptySections,
      templates,
      variants: emptyVariants,
    };
  }

  return {
    error: null,
    kinds: ojtTemplateKinds.map((kind) => ({
      label: ojtTemplateLabels[kind],
      value: kind,
    })),
    sections: sectionsResult.value.map((section) => ({
      label: `${section.programCode} · ${section.termCode} · ${section.code}`,
      studentCount: section.studentCount,
      value: section.id,
    })),
    templates,
    variants: [
      { label: "General endorsement letter", value: "general" },
      { label: "Named endorsement letter", value: "named" },
    ],
  };
};

export const loadRepresentativePlacements = async (actor: Actor, url: URL) => {
  const students = pageRequest(url, "page");

  const result = await runServerEffect(
    readRepresentativeInternSummaries({ actor, ...students.query })
  );

  if (!result.ok) {
    return {
      error: diagnose(result.error).message,
      rows: emptyRepresentativeRows,
    };
  }

  const rows: RepresentativePlacementRow[] = result.value
    .slice(0, pageSize)
    .map((row) => {
      const status = placementStatusOf(row.status);

      return {
        adviserName: row.adviserName,
        branchName: row.branchName,
        officialMinutes: row.credit.officialMinutes,
        officialStartDate: row.officialStartDate,
        positionTitle: row.positionTitle,
        programName: row.programName,
        remainingMinutes: row.credit.remainingMinutes,
        semesterEndDate: row.semesterEndDate,
        slug: row.slug,
        statusLabel: status.label,
        studentName: row.studentName,
        targetMinutes: row.credit.targetMinutes,
      };
    });

  return {
    error: null,
    rows,
    students: students.links(result.value.length),
  };
};
