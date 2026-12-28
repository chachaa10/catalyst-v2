import type { RequirementSubmissionMode } from "@core/shared/requirement-mode";
import { describe, expect, it } from "vite-plus/test";

import {
  buildRequirementDetail,
  buildRequirementsList,
  deriveRequirementHours,
} from "./requirements-view";
import type {
  RequirementFacts,
  RequirementPlacementFacts,
  RequirementSubmissionFacts,
  StudentRequirementsFacts,
} from "./requirements-view";

const placed: RequirementPlacementFacts = {
  approvedMinutes: 0,
  carryOverMinutes: 0,
  companyName: "Company",
  id: "placement-1",
  officialMinutes: 0,
  pefThresholdHoursSnapshot: null,
  requiredHoursSnapshot: 300,
  slug: "placement-1",
  status: "pending_requirements",
};

const submission = (input: Partial<RequirementSubmissionFacts> = {}) =>
  ({
    approvedVersionId: null,
    createdAt: "2026-09-01T00:00:00.000Z",
    id: "submission-1",
    physicalReceivedAt: null,
    physicalReceivedByName: null,
    physicalReceivedNote: null,
    reviewFeedback: null,
    reviewedAt: null,
    reviewerName: null,
    slug: "submission-1",
    status: "pending_submission",
    submittedAt: null,
    versions: [
      {
        createdAt: "2026-09-01T00:00:00.000Z",
        documentId: "file-1",
        fileName: "file.pdf",
        id: "version-1",
        isCurrent: true,
        notes: null,
        sizeBytes: 1000,
        versionNo: 1,
      },
    ],
    ...input,
  }) satisfies RequirementSubmissionFacts;

const moaRequirement = (
  mode: RequirementSubmissionMode,
  input: Partial<RequirementFacts> = {}
) =>
  ({
    allowedFileFormats: "pdf",
    deadline: null,
    id: "requirement-1",
    instructions: null,
    isRequired: true,
    name: "Memorandum of Agreement (MOA)",
    scope: null,
    slug: "moa",
    stage: "pre_deployment",
    submissionMode: mode,
    submissions: [],
    templates: [],
    ...input,
  }) satisfies RequirementFacts;

const factsFor = (
  requirement: RequirementFacts,
  placement: RequirementPlacementFacts | null = placed
) =>
  ({
    enrollment: {
      id: "enrollment-1",
      programId: "program-1",
      scopeLabel: "BSIT · A · First",
      sectionId: "section-1",
      termId: "term-1",
      yearLevel: 3,
    },
    placement,
    requirements: [requirement],
  }) satisfies StudentRequirementsFacts;

const pefRequirement = () =>
  moaRequirement("digital", {
    name: "Performance Evaluation Form",
    slug: "performance-evaluation-form",
    stage: "completion",
  });

const moaReady = (facts: StudentRequirementsFacts, today = "2026-09-10") => {
  const list = buildRequirementsList({ facts, today });

  const slot = list.initialFolder.items.find(
    (item) => item.kind === "memorandum_of_agreement"
  );

  return {
    ...slot,
    ready: !list.initialFolder.missingLabels.includes(
      "Memorandum of Agreement (MOA)"
    ),
  };
};

describe("folder slot readiness by submission mode", () => {
  it("requires a recorded physical receipt for physical mode", () => {
    const mode: RequirementSubmissionMode = "physical";
    expect(moaReady(factsFor(moaRequirement(mode)))).toMatchObject({
      ready: false,
      statusKey: "missing",
    });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [submission({ status: "pending_submission" })],
          })
        )
      )
    ).toMatchObject({ ready: false, statusKey: "draft" });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [submission({ status: "approved" })],
          })
        )
      )
    ).toMatchObject({ ready: false, statusKey: "approved" });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [
              submission({
                physicalReceivedAt: "2026-09-02T00:00:00.000Z",
                status: "approved",
              }),
            ],
          })
        )
      )
    ).toMatchObject({ ready: true, statusKey: "approved" });
  });

  it("requires a digital submission for digital mode", () => {
    const mode: RequirementSubmissionMode = "digital";
    expect(moaReady(factsFor(moaRequirement(mode)))).toMatchObject({
      ready: false,
    });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [submission({ status: "pending_submission" })],
          })
        )
      )
    ).toMatchObject({ ready: true, statusKey: "draft" });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [submission({ status: "submitted" })],
          })
        )
      )
    ).toMatchObject({ ready: true, statusKey: "submitted" });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [
              submission({
                physicalReceivedAt: "2026-09-02T00:00:00.000Z",
                status: "under_review",
              }),
            ],
          })
        )
      )
    ).toMatchObject({ ready: true });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [submission({ status: "approved" })],
          })
        )
      )
    ).toMatchObject({ ready: true, statusKey: "approved" });
  });

  it("requires both a digital file and physical receipt for both mode", () => {
    const mode: RequirementSubmissionMode = "both";
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [submission({ status: "approved" })],
          })
        )
      )
    ).toMatchObject({ ready: false });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [
              submission({
                physicalReceivedAt: "2026-09-02T00:00:00.000Z",
                status: "under_review",
              }),
            ],
          })
        )
      )
    ).toMatchObject({ ready: true });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [
              submission({
                physicalReceivedAt: "2026-09-02T00:00:00.000Z",
                status: "approved",
              }),
            ],
          })
        )
      )
    ).toMatchObject({ ready: true });
  });

  it("accepts a digital file or physical receipt for either mode", () => {
    const mode: RequirementSubmissionMode = "either";
    expect(moaReady(factsFor(moaRequirement(mode)))).toMatchObject({
      ready: false,
    });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [submission({ status: "pending_submission" })],
          })
        )
      )
    ).toMatchObject({ ready: true });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [submission({ status: "approved" })],
          })
        )
      )
    ).toMatchObject({ ready: true });
    expect(
      moaReady(
        factsFor(
          moaRequirement(mode, {
            submissions: [
              submission({
                physicalReceivedAt: "2026-09-02T00:00:00.000Z",
                status: "approved",
              }),
            ],
          })
        )
      )
    ).toMatchObject({ ready: true });
  });
});

describe("official credit and PEF threshold", () => {
  it("uses official credited minutes rather than raw approved minutes", () => {
    const hours = deriveRequirementHours({
      ...placed,
      approvedMinutes: 9000,
      carryOverMinutes: 1000,
      officialMinutes: 4000,
    });

    expect(hours.approvedMinutes).toBe(4000);
    expect(hours.officialMinutes).toBe(4000);
    expect(hours.gateOpen).toBeFalsy();
  });

  it("unlocks PEF at the locked threshold instead of target hours", () => {
    const facts = factsFor(pefRequirement(), {
      ...placed,
      officialMinutes: 12_000,
      pefThresholdHoursSnapshot: 200,
      requiredHoursSnapshot: 300,
    });

    const hours = deriveRequirementHours(facts.placement);

    const detail = buildRequirementDetail({
      facts,
      requirementSlug: "performance-evaluation-form",
      today: "2026-09-10",
    });

    expect(hours.gateOpen).toBeFalsy();
    expect(hours.pefGateOpen).toBeTruthy();
    expect(hours.pefThresholdMinutes).toBe(12_000);
    expect(detail).toMatchObject({
      locked: false,
      statusKey: "missing",
      templateLocked: false,
    });
  });

  it("locks PEF below the locked threshold with threshold facts", () => {
    const facts = factsFor(pefRequirement(), {
      ...placed,
      officialMinutes: 11_999,
      pefThresholdHoursSnapshot: 200,
      requiredHoursSnapshot: 300,
    });

    const detail = buildRequirementDetail({
      facts,
      requirementSlug: "performance-evaluation-form",
      today: "2026-09-10",
    });

    expect(detail).toMatchObject({
      locked: true,
      lockedReason: {
        code: "pef_below_target",
        facts: {
          officialMinutes: 11_999,
          targetMinutes: 12_000,
        },
      },
      statusKey: "not_yet_available",
      templateLocked: true,
    });
  });

  it("locks PEF when no locked threshold is present", () => {
    const facts = factsFor(pefRequirement(), {
      ...placed,
      officialMinutes: 30_000,
      pefThresholdHoursSnapshot: null,
      requiredHoursSnapshot: 300,
    });

    const detail = buildRequirementDetail({
      facts,
      requirementSlug: "performance-evaluation-form",
      today: "2026-09-10",
    });

    expect(detail).toMatchObject({
      locked: true,
      lockedReason: {
        code: "pef_no_target",
      },
      templateLocked: true,
    });
  });
});
