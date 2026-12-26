import { describe, expect, it } from "vite-plus/test";

import { canTransition, statusAfterExpiry } from "./application-policy";
import {
  eligibilityProblemRecordsFor,
  nextActorFor,
  offerAcceptanceBlockedReasonsFor,
  offerAcceptanceProblemFor,
  offerResponseConflictFor,
  postingOpenProblemFor,
} from "./application-rules";

const now = new Date("2026-06-01T00:00:00.000Z");

const posting = {
  archivedAt: null,
  company: {
    archivedAt: null,
    status: "verified",
    suspendedAt: null,
  },
  deadline: new Date("2026-12-31T00:00:00.000Z"),
  eligibleAllPrograms: false,
  postingPrograms: [{ program: { ojtStartYear: 3 }, programId: 10n }],
  status: "published",
};

const enrollment = {
  program: { ojtStartYear: 3, requiredHoursDefault: 300 },
  programId: 10n,
  status: "enrolled",
  term: { status: "active" },
  yearLevel: 3,
};

const offer = {
  applicationStatus: "offered",
  offerExpiresAt: new Date("2026-06-02T00:00:00.000Z"),
  offerStatus: "pending",
};

describe("posting open rule", () => {
  it("returns null for an open verified posting before the deadline", () => {
    expect(postingOpenProblemFor({ now, posting })).toBeNull();
  });

  it("returns the first company problem before a posting problem", () => {
    expect(
      postingOpenProblemFor({
        now,
        posting: {
          ...posting,
          archivedAt: new Date("2026-05-01T00:00:00.000Z"),
          company: { ...posting.company, status: "suspended" },
        },
      })
    ).toBe("company_suspended");
  });

  it("accepts through April 7 and rejects at midnight on April 8 in Manila", () => {
    const marchPosting = { ...posting, deadline: new Date("2027-03-31") };

    expect(
      postingOpenProblemFor({
        now: new Date("2027-04-07T15:59:59.999Z"),
        posting: marchPosting,
      })
    ).toBeNull();
    expect(
      postingOpenProblemFor({
        now: new Date("2027-04-07T16:00:00.000Z"),
        posting: marchPosting,
      })
    ).toBe("application_deadline_passed");
  });
});

describe("eligibility rule", () => {
  it("accepts a matching enrolled student", () => {
    expect(
      eligibilityProblemRecordsFor({
        enrollment,
        hasPlacement: false,
        posting,
      })
    ).toStrictEqual([]);
  });

  it("reports placement, enrollment, program and year level problems", () => {
    const problems = eligibilityProblemRecordsFor({
      enrollment: { ...enrollment, programId: 20n, yearLevel: 2 },
      hasPlacement: true,
      posting,
    });

    expect(problems.map((problem) => problem.reason)).toStrictEqual([
      "ongoing_placement_exists",
      "posting_program_mismatch",
      "posting_year_level_too_low",
    ]);
    expect(problems.at(-1)?.requiredYearLevel).toBe(3);
  });
});

describe("offer response rule", () => {
  it("accepts an open pending offer for an offered application", () => {
    expect(offerResponseConflictFor({ ...offer, now })).toBeNull();
  });

  it("accepts a response exactly at the offer deadline", () => {
    expect(
      offerResponseConflictFor({
        ...offer,
        now: offer.offerExpiresAt,
      })
    ).toBeNull();
  });

  it("rejects a response strictly after the offer deadline", () => {
    expect(
      offerResponseConflictFor({
        ...offer,
        now: new Date(offer.offerExpiresAt.getTime() + 1),
      })
    ).toBe("offer_expired");
  });

  it("prefers the expired result over the answered result", () => {
    expect(
      offerResponseConflictFor({
        ...offer,
        now,
        offerExpiresAt: new Date("2026-05-01T00:00:00.000Z"),
      })
    ).toBe("offer_expired");
  });

  it("rejects an answered offer and a closed application", () => {
    expect(
      offerResponseConflictFor({ ...offer, now, offerStatus: "declined" })
    ).toBe("offer_no_longer_open");
    expect(
      offerResponseConflictFor({
        ...offer,
        applicationStatus: "closed",
        now,
      })
    ).toBe("application_no_longer_open");
  });
});

describe("offer acceptance rule", () => {
  it("accepts a valid offer when all facts pass", () => {
    expect(
      offerAcceptanceProblemFor({
        applicationStatus: "offered",
        enrollment,
        freeSlots: 1,
        now,
        offerExpiresAt: offer.offerExpiresAt,
        offerStatus: "pending",
        ongoingPlacement: false,
        posting,
      })
    ).toBeNull();
  });

  it("returns the first blocking fact in rule order", () => {
    expect(
      offerAcceptanceProblemFor({
        applicationStatus: "offered",
        enrollment,
        freeSlots: 0,
        now,
        offerExpiresAt: offer.offerExpiresAt,
        offerStatus: "pending",
        ongoingPlacement: false,
        posting: {
          ...posting,
          archivedAt: new Date("2026-05-01T00:00:00.000Z"),
        },
      })
    ).toStrictEqual({ reason: "posting_archived" });
  });

  it("reports a missing required hours target after eligibility passes", () => {
    expect(
      offerAcceptanceProblemFor({
        applicationStatus: "offered",
        enrollment: {
          ...enrollment,
          program: { ojtStartYear: 3, requiredHoursDefault: 0 },
        },
        freeSlots: 1,
        now,
        offerExpiresAt: offer.offerExpiresAt,
        offerStatus: "pending",
        ongoingPlacement: false,
        posting,
      })
    ).toStrictEqual({ reason: "program_required_hours_missing" });
  });
});

describe("offer acceptance preview rule", () => {
  it("collects each blocking reason once in display order", () => {
    expect(
      offerAcceptanceBlockedReasonsFor({
        applicationStatus: "offered",
        enrollment: null,
        freeSlots: 0,
        now,
        offerExpiresAt: new Date("2026-05-01T00:00:00.000Z"),
        offerStatus: "pending",
        ongoingPlacement: true,
        posting,
      })
    ).toStrictEqual([
      "offer_expired",
      "posting_no_free_slot",
      "ongoing_placement_exists",
      "enrollment_required",
      "program_required_hours_missing",
    ]);
  });
});

describe("offer expiry status rule", () => {
  it("moves an offered application to expired and allows a new offer", () => {
    expect(statusAfterExpiry("offered")).toBe("expired");
    expect(canTransition("offered", "expired")).toBeTruthy();
    expect(canTransition("expired", "offered")).toBeTruthy();
  });
});

describe("next actor rule", () => {
  it("asks the student to answer an open offer", () => {
    expect(nextActorFor({ dbStatus: "offered", interview: null })).toBe(
      "student_respond_offer"
    );
  });

  it("asks the student to confirm a scheduled interview", () => {
    expect(
      nextActorFor({
        dbStatus: "shortlisted",
        interview: {
          confirmed: false,
          confirmedAt: null,
          mode: "onsite",
          notes: null,
          pendingReschedule: false,
          rescheduleRequests: [],
          scheduledAt: "2026-06-03T00:00:00.000Z",
        },
      })
    ).toBe("student_confirm_interview");
  });
});
