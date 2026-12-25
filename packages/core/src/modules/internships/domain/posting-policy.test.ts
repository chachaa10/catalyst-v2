import { describe, expect, it } from "vite-plus/test";

import {
  canEditPosting,
  canPublishPosting,
  canReopenPosting,
  postingAcceptance,
  postingFieldProblems,
} from "./posting-policy";
import type { PostingFacts, PostingFields } from "./posting-policy";

const startsAt = new Date("2026-08-01T00:00:00.000Z");
const deadline = new Date("2026-07-01T00:00:00.000Z");

const fields = (applicationDeadline: Date) =>
  ({
    applicationDeadline,
    description: "A full description of the internship role",
    endsAt: new Date("2026-08-31T00:00:00.000Z"),
    location: "Manila",
    slots: 5,
    startsAt,
    title: "Intern",
    workMode: "onsite",
  }) satisfies PostingFields;

const factsWithStatus = (status: PostingFacts["status"]) =>
  ({
    applicationCount: 0,
    applicationDeadline: deadline,
    companyId: "company-1",
    filledSlots: 0,
    slots: 5,
    status,
    termState: "active",
  }) satisfies PostingFacts;

describe("posting deadline validation", () => {
  it("rejects a deadline equal to the start date", () => {
    expect(postingFieldProblems(fields(startsAt))).toStrictEqual([
      "the_deadline_must_fall_before_the_start_date",
    ]);
  });

  it("accepts a deadline strictly before the start date", () => {
    expect(postingFieldProblems(fields(deadline))).toStrictEqual([]);
  });
});

describe("posting deadline boundary", () => {
  it("agrees on publishing and acceptance at the deadline", () => {
    const now = deadline;

    expect(canPublishPosting(factsWithStatus("draft"), now)).toBeTruthy();
    expect(
      postingAcceptance(factsWithStatus("published"), now).allowed
    ).toBeTruthy();
    expect(canPublishPosting(factsWithStatus("draft"), now)).toBe(
      postingAcceptance(factsWithStatus("published"), now).allowed
    );
  });

  it("agrees on publishing and acceptance strictly after the deadline", () => {
    const now = new Date(deadline.getTime() + 1);

    expect(canPublishPosting(factsWithStatus("draft"), now)).toBeFalsy();
    expect(
      postingAcceptance(factsWithStatus("published"), now).allowed
    ).toBeFalsy();
    expect(canPublishPosting(factsWithStatus("draft"), now)).toBe(
      postingAcceptance(factsWithStatus("published"), now).allowed
    );
  });
});

describe("posting takedown policy", () => {
  it("allows correction edits only while a takedown is open for correction", () => {
    const takenDown = {
      ...factsWithStatus("closed"),
      applicationCount: 3,
      takedownStatus: "taken_down" as const,
    };

    const returned = {
      ...takenDown,
      takedownStatus: "returned" as const,
    };

    const underReview = {
      ...takenDown,
      takedownStatus: "pending_review" as const,
    };

    expect(canEditPosting(takenDown)).toBeTruthy();
    expect(canEditPosting(returned)).toBeTruthy();
    expect(canEditPosting(underReview)).toBeFalsy();
  });

  it("blocks publication and reopening until Auditor approval clears the takedown", () => {
    const draft = {
      ...factsWithStatus("draft"),
      takedownStatus: "approved" as const,
    };

    expect(canPublishPosting(draft, deadline)).toBeTruthy();
    expect(
      canPublishPosting(
        { ...draft, takedownStatus: "taken_down" as const },
        deadline
      )
    ).toBeFalsy();
    expect(
      canPublishPosting(
        { ...draft, takedownStatus: "pending_review" as const },
        deadline
      )
    ).toBeFalsy();
    expect(
      canPublishPosting(
        { ...draft, takedownStatus: "returned" as const },
        deadline
      )
    ).toBeFalsy();
    expect(
      canReopenPosting(
        {
          ...factsWithStatus("closed"),
          takedownStatus: "taken_down" as const,
        },
        deadline
      )
    ).toBeFalsy();
  });
});
