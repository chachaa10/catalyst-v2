import { addDaysToDateOnly } from "@core/modules/ojt-records/domain/time-calendar";
import {
  computePlacementCredit,
  moaCoverageValidOn,
  moaCoveredAtPlacementStart,
  moaRecordingAllowedOn,
  placementHeldOn,
  recordingBlockedMessage,
  recordingBlockedReason,
} from "@core/modules/ojt-records/domain/work-eligibility";
import type {
  MoaCoverageFact,
  OvertimeAuthorizationFact,
  PlacementCreditFacts,
  PlacementCreditTimeFact,
} from "@core/modules/ojt-records/domain/work-eligibility";
import { describe, expect, it } from "vite-plus/test";

const coverage = (overrides: Partial<MoaCoverageFact> = {}) =>
  ({
    agreementReference: "MOA-2026-001",
    coveredFrom: "2026-11-01",
    coveredProgramId: null,
    coveredUntil: null,
    coveredWorkplace: null,
    isActive: true,
    notarized: true,
    slug: "coverage-one",
    ...overrides,
  }) satisfies MoaCoverageFact;

const creditTimeRecord = (
  workDate: string,
  renderedMinutes: number,
  status = "approved"
) =>
  ({
    renderedMinutes,
    status,
    workDate,
  }) satisfies PlacementCreditTimeFact;

const authorization = (overrides: Partial<OvertimeAuthorizationFact> = {}) =>
  ({
    coveredFrom: "2026-12-07",
    coveredUntil: null,
    id: "authorization-one",
    maxMinutes: null,
    status: "approved",
    ...overrides,
  }) satisfies OvertimeAuthorizationFact;

const creditFacts = (overrides: Partial<PlacementCreditFacts> = {}) =>
  ({
    carryOverMinutes: 0,
    creditCeilingMinutes: null,
    dailyLimitMinutes: 480,
    initialRequirementsCleared: true,
    moaCoverageConfirmed: true,
    overtimeAuthorizations: [],
    pefThresholdMinutes: null,
    targetMinutes: null,
    timeRecords: [],
    ...overrides,
  }) satisfies PlacementCreditFacts;

const approvedDays = (count: number, minutes: number) => {
  const days: PlacementCreditTimeFact[] = [];

  for (let index = 0; index < count; index += 1) {
    days.push(
      creditTimeRecord(addDaysToDateOnly("2026-01-04", index), minutes)
    );
  }

  return days;
};

describe("MOA coverage validity", () => {
  it("requires active notarized coverage within the covered dates", () => {
    expect({
      activeEnd: moaCoverageValidOn(coverage(), "2026-11-30"),
      activeStart: moaCoverageValidOn(coverage(), "2026-11-01"),
      beforeStart: moaCoverageValidOn(coverage(), "2026-10-31"),
      inactive: moaCoverageValidOn(coverage({ isActive: false }), "2026-11-10"),
      notarized: moaCoverageValidOn(
        coverage({ notarized: false }),
        "2026-11-10"
      ),
      onUntil: moaCoverageValidOn(
        coverage({ coveredUntil: "2026-11-15" }),
        "2026-11-15"
      ),
      afterUntil: moaCoverageValidOn(
        coverage({ coveredUntil: "2026-11-15" }),
        "2026-11-16"
      ),
    }).toStrictEqual({
      activeEnd: true,
      activeStart: true,
      afterUntil: false,
      beforeStart: false,
      inactive: false,
      notarized: false,
      onUntil: true,
    });
  });

  it("validates program and workplace scope when scope facts are supplied", () => {
    const scoped = coverage({
      coveredProgramId: "program-one",
      coveredWorkplace: "Branch A",
    });

    const scope = { programId: "program-one", workplace: "Branch A" };

    expect({
      mismatchProgram: moaCoverageValidOn(scoped, "2026-11-10", {
        ...scope,
        programId: "program-two",
      }),
      mismatchWorkplace: moaCoverageValidOn(scoped, "2026-11-10", {
        ...scope,
        workplace: "Branch B",
      }),
      matching: moaCoverageValidOn(scoped, "2026-11-10", scope),
      programOnly: moaCoverageValidOn(scoped, "2026-11-10", {
        programId: "program-one",
      }),
      scopeOmitted: moaCoverageValidOn(scoped, "2026-11-10"),
      unscopedCoverage: moaCoverageValidOn(coverage(), "2026-11-10", {
        programId: "program-any",
        workplace: "Any Branch",
      }),
    }).toStrictEqual({
      matching: true,
      mismatchProgram: false,
      mismatchWorkplace: false,
      programOnly: true,
      scopeOmitted: true,
      unscopedCoverage: true,
    });
  });

  it("applies scope to start coverage and recording checks", () => {
    const scoped = coverage({
      coveredFrom: "2026-11-01",
      coveredProgramId: "program-one",
      coveredUntil: "2026-11-15",
      coveredWorkplace: "Branch A",
    });

    const scope = { programId: "program-one", workplace: "Branch A" };

    expect(
      moaCoveredAtPlacementStart({
        coverages: [scoped],
        officialStartDate: "2026-11-02",
        scope,
      })
    ).toBeTruthy();
    expect(
      moaCoveredAtPlacementStart({
        coverages: [scoped],
        officialStartDate: "2026-11-02",
        scope: { programId: "program-two", workplace: "Branch A" },
      })
    ).toBeFalsy();
    expect(
      moaRecordingAllowedOn({
        coverages: [scoped],
        date: "2026-11-10",
        officialStartDate: "2026-11-02",
        scope: { programId: "program-two", workplace: "Branch A" },
      })
    ).toBeFalsy();
  });

  it("allows later dates after coverage valid at official start expires", () => {
    const initial = coverage({
      coveredUntil: "2026-11-15",
    });

    expect(
      moaRecordingAllowedOn({
        coverages: [initial],
        date: "2026-12-20",
        officialStartDate: "2026-11-02",
      })
    ).toBeTruthy();
    expect(
      moaCoveredAtPlacementStart({
        coverages: [initial],
        officialStartDate: "2026-11-02",
      })
    ).toBeTruthy();
  });

  it("allows renewal coverage added after official start", () => {
    const renewal = coverage({
      coveredFrom: "2026-12-20",
      coveredUntil: null,
    });

    expect(
      moaRecordingAllowedOn({
        coverages: [renewal],
        date: "2026-12-25",
        officialStartDate: "2026-11-02",
      })
    ).toBeTruthy();
    expect(
      moaRecordingAllowedOn({
        coverages: [renewal],
        date: "2026-11-05",
        officialStartDate: "2026-11-02",
      })
    ).toBeFalsy();
    expect(
      moaCoveredAtPlacementStart({
        coverages: [renewal],
        officialStartDate: "2026-11-02",
      })
    ).toBeFalsy();
  });
});

describe("recording blocked reasons", () => {
  const baseInput = {
    coverages: [coverage()],
    date: "2026-11-10",
    holds: [],
    officialStartDate: "2026-11-02",
    placementStatus: "active",
  } as const;

  it("blocks active placements with no coverage", () => {
    const reason = recordingBlockedReason({ ...baseInput, coverages: [] });

    expect(reason).toBe("moa_coverage_missing");
    expect(recordingBlockedMessage(reason ?? "moa_coverage_missing")).toBe(
      "Your adviser must confirm valid notarized MOA coverage for this date before you can record work."
    );
  });

  it("blocks active placements whose coverage does not match placement scope", () => {
    const scoped = coverage({
      coveredProgramId: "program-one",
      coveredWorkplace: "Branch A",
    });

    expect(
      recordingBlockedReason({
        ...baseInput,
        coverages: [scoped],
        scope: { programId: "program-two", workplace: "Branch A" },
      })
    ).toBe("moa_coverage_missing");
    expect(
      recordingBlockedReason({
        ...baseInput,
        coverages: [scoped],
        scope: { programId: "program-one", workplace: "Branch A" },
      })
    ).toBeNull();
  });

  it("allows active placements with valid coverage", () => {
    expect(recordingBlockedReason(baseInput)).toBeNull();
  });

  it("blocks closed, paused and held dates before coverage checks", () => {
    expect(
      recordingBlockedReason({ ...baseInput, placementStatus: "completed" })
    ).toBe("placement_closed");
    expect(
      recordingBlockedReason({ ...baseInput, placementStatus: "cancelled" })
    ).toBe("placement_closed");
    expect(
      recordingBlockedReason({ ...baseInput, placementStatus: "terminated" })
    ).toBe("placement_closed");
    expect(
      recordingBlockedReason({ ...baseInput, placementStatus: "inactive" })
    ).toBe("placement_paused");
    expect(
      recordingBlockedReason({
        ...baseInput,
        coverages: [],
        holds: [
          {
            endsOn: null,
            startsOn: "2026-11-01",
            status: "active",
          },
        ],
      })
    ).toBe("formal_hold");
  });

  it("honors hold date ranges and released holds", () => {
    const active = {
      endsOn: "2026-11-12",
      startsOn: "2026-11-10",
      status: "active",
    } as const;

    expect(placementHeldOn([active], "2026-11-09")).toBeFalsy();
    expect(placementHeldOn([active], "2026-11-10")).toBeTruthy();
    expect(placementHeldOn([active], "2026-11-12")).toBeTruthy();
    expect(placementHeldOn([active], "2026-11-13")).toBeFalsy();
    expect(
      placementHeldOn([{ ...active, status: "released" }], "2026-11-10")
    ).toBeFalsy();
  });
});

describe("placement credit", () => {
  it("uses the configured daily limit and withholds excess overtime", () => {
    const elevatedLimit = computePlacementCredit(
      creditFacts({
        dailyLimitMinutes: 600,
        timeRecords: [creditTimeRecord("2026-12-07", 540)],
      })
    );

    const standardLimit = computePlacementCredit(
      creditFacts({
        dailyLimitMinutes: 480,
        timeRecords: [creditTimeRecord("2026-12-07", 540)],
      })
    );

    expect({
      elevated: {
        approvedOvertimeMinutes: elevatedLimit.approvedOvertimeMinutes,
        officialMinutes: elevatedLimit.officialMinutes,
        pendingOvertimeMinutes: elevatedLimit.pendingOvertimeMinutes,
        regularApprovedMinutes: elevatedLimit.regularApprovedMinutes,
      },
      standard: {
        approvedOvertimeMinutes: standardLimit.approvedOvertimeMinutes,
        officialMinutes: standardLimit.officialMinutes,
        pendingOvertimeMinutes: standardLimit.pendingOvertimeMinutes,
        regularApprovedMinutes: standardLimit.regularApprovedMinutes,
      },
    }).toStrictEqual({
      elevated: {
        approvedOvertimeMinutes: 0,
        officialMinutes: 540,
        pendingOvertimeMinutes: 0,
        regularApprovedMinutes: 540,
      },
      standard: {
        approvedOvertimeMinutes: 60,
        officialMinutes: 480,
        pendingOvertimeMinutes: 60,
        regularApprovedMinutes: 480,
      },
    });
  });

  it("allocates overtime across approvals once and classifies denied and pending excess", () => {
    const summary = computePlacementCredit(
      creditFacts({
        overtimeAuthorizations: [
          authorization({
            coveredFrom: "2026-12-07",
            coveredUntil: "2026-12-08",
            id: "approval-a",
            maxMinutes: 180,
          }),
          authorization({
            coveredFrom: "2026-12-08",
            coveredUntil: "2026-12-08",
            id: "approval-b",
            maxMinutes: 30,
          }),
          authorization({
            coveredFrom: "2026-12-09",
            coveredUntil: "2026-12-09",
            id: "denial-a",
            status: "denied",
          }),
        ],
        timeRecords: [
          creditTimeRecord("2026-12-07", 600),
          creditTimeRecord("2026-12-08", 600),
          creditTimeRecord("2026-12-09", 500),
        ],
      })
    );

    expect({
      actualRenderedMinutes: summary.actualRenderedMinutes,
      approvedOvertimeMinutes: summary.approvedOvertimeMinutes,
      approvedRenderedMinutes: summary.approvedRenderedMinutes,
      authorizedOvertimeMinutes: summary.authorizedOvertimeMinutes,
      deniedOvertimeMinutes: summary.deniedOvertimeMinutes,
      officialMinutes: summary.officialMinutes,
      pendingOvertimeMinutes: summary.pendingOvertimeMinutes,
      regularApprovedMinutes: summary.regularApprovedMinutes,
      verifiedMinutes: summary.verifiedMinutes,
    }).toStrictEqual({
      actualRenderedMinutes: 1700,
      approvedOvertimeMinutes: 260,
      approvedRenderedMinutes: 1700,
      authorizedOvertimeMinutes: 210,
      deniedOvertimeMinutes: 20,
      officialMinutes: 1650,
      pendingOvertimeMinutes: 30,
      regularApprovedMinutes: 1440,
      verifiedMinutes: 1650,
    });
  });

  it("caps credit, carries over minutes and calculates remaining and progress", () => {
    const summary = computePlacementCredit(
      creditFacts({
        carryOverMinutes: 300,
        creditCeilingMinutes: 1200,
        pefThresholdMinutes: 1200,
        targetMinutes: 1000,
        timeRecords: [
          creditTimeRecord("2026-12-07", 500),
          creditTimeRecord("2026-12-08", 500),
          creditTimeRecord("2026-12-09", 500),
        ],
      })
    );

    expect(summary).toStrictEqual({
      actualRenderedMinutes: 1500,
      approvedOvertimeMinutes: 60,
      approvedRenderedMinutes: 1500,
      authorizedOvertimeMinutes: 0,
      creditWithheldMinutes: 0,
      deniedOvertimeMinutes: 0,
      excessOverTargetMinutes: 200,
      officialMinutes: 1200,
      pendingOvertimeMinutes: 60,
      pefUnlocked: true,
      progressPercent: 100,
      regularApprovedMinutes: 1440,
      remainingMinutes: 0,
      verifiedMinutes: 1440,
    });
  });

  it("requires both initial clearance and notarized coverage for official credit", () => {
    const cases = [
      {
        expectedOfficial: 0,
        expectedWithheld: 480,
        initialRequirementsCleared: false,
        moaCoverageConfirmed: false,
      },
      {
        expectedOfficial: 0,
        expectedWithheld: 480,
        initialRequirementsCleared: false,
        moaCoverageConfirmed: true,
      },
      {
        expectedOfficial: 0,
        expectedWithheld: 480,
        initialRequirementsCleared: true,
        moaCoverageConfirmed: false,
      },
      {
        expectedOfficial: 480,
        expectedWithheld: 0,
        initialRequirementsCleared: true,
        moaCoverageConfirmed: true,
      },
    ];

    for (const entry of cases) {
      const summary = computePlacementCredit(
        creditFacts({
          initialRequirementsCleared: entry.initialRequirementsCleared,
          moaCoverageConfirmed: entry.moaCoverageConfirmed,
          targetMinutes: 960,
          timeRecords: [creditTimeRecord("2026-12-07", 480)],
        })
      );

      expect({
        creditWithheldMinutes: summary.creditWithheldMinutes,
        officialMinutes: summary.officialMinutes,
        progressPercent: summary.progressPercent,
        remainingMinutes: summary.remainingMinutes,
        verifiedMinutes: summary.verifiedMinutes,
      }).toStrictEqual({
        creditWithheldMinutes: entry.expectedWithheld,
        officialMinutes: entry.expectedOfficial,
        progressPercent: entry.expectedOfficial === 0 ? 0 : 50,
        remainingMinutes: 960 - entry.expectedOfficial,
        verifiedMinutes: 480,
      });
    }
  });

  it("counts actual rendered minutes apart from approved credit", () => {
    const summary = computePlacementCredit(
      creditFacts({
        timeRecords: [
          creditTimeRecord("2026-12-07", 480),
          creditTimeRecord("2026-12-08", 600, "submitted"),
          creditTimeRecord("2026-12-09", 120, "draft"),
          creditTimeRecord("2026-12-10", 999, "voided"),
        ],
      })
    );

    expect({
      actualRenderedMinutes: summary.actualRenderedMinutes,
      officialMinutes: summary.officialMinutes,
      regularApprovedMinutes: summary.regularApprovedMinutes,
      verifiedMinutes: summary.verifiedMinutes,
    }).toStrictEqual({
      actualRenderedMinutes: 1200,
      officialMinutes: 480,
      regularApprovedMinutes: 480,
      verifiedMinutes: 480,
    });
  });

  it("derives PEF unlock from official credit against the locked threshold", () => {
    const atThreshold = computePlacementCredit(
      creditFacts({
        creditCeilingMinutes: 30_000,
        pefThresholdMinutes: 25_800,
        targetMinutes: 29_160,
        timeRecords: [
          ...approvedDays(53, 480),
          creditTimeRecord(addDaysToDateOnly("2026-01-04", 53), 360),
        ],
      })
    );

    const belowThreshold = computePlacementCredit(
      creditFacts({
        creditCeilingMinutes: 30_000,
        pefThresholdMinutes: 25_800,
        targetMinutes: 29_160,
        timeRecords: [
          ...approvedDays(53, 480),
          creditTimeRecord(addDaysToDateOnly("2026-01-04", 53), 359),
        ],
      })
    );

    const withheldRendered = computePlacementCredit(
      creditFacts({
        creditCeilingMinutes: 30_000,
        moaCoverageConfirmed: false,
        pefThresholdMinutes: 25_800,
        targetMinutes: 29_160,
        timeRecords: [
          ...approvedDays(53, 480),
          creditTimeRecord(addDaysToDateOnly("2026-01-04", 53), 360),
        ],
      })
    );

    expect({
      atThreshold: {
        officialMinutes: atThreshold.officialMinutes,
        pefUnlocked: atThreshold.pefUnlocked,
        progressPercent: atThreshold.progressPercent,
        remainingMinutes: atThreshold.remainingMinutes,
      },
      belowThreshold: {
        officialMinutes: belowThreshold.officialMinutes,
        pefUnlocked: belowThreshold.pefUnlocked,
      },
      withheldRendered: {
        creditWithheldMinutes: withheldRendered.creditWithheldMinutes,
        officialMinutes: withheldRendered.officialMinutes,
        pefUnlocked: withheldRendered.pefUnlocked,
        progressPercent: withheldRendered.progressPercent,
        remainingMinutes: withheldRendered.remainingMinutes,
        verifiedMinutes: withheldRendered.verifiedMinutes,
      },
    }).toStrictEqual({
      atThreshold: {
        officialMinutes: 25_800,
        pefUnlocked: true,
        progressPercent: 88.48,
        remainingMinutes: 3360,
      },
      belowThreshold: {
        officialMinutes: 25_799,
        pefUnlocked: false,
      },
      withheldRendered: {
        creditWithheldMinutes: 25_800,
        officialMinutes: 0,
        pefUnlocked: false,
        progressPercent: 0,
        remainingMinutes: 29_160,
        verifiedMinutes: 25_800,
      },
    });
  });
});
