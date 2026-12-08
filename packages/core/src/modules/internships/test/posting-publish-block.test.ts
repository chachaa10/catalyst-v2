import {
  canPublishPosting,
  publishBlockCodes,
  publishBlockOf,
} from "@core/modules/internships/internships.public";
import type { PostingFacts } from "@core/modules/internships/internships.public";
import { describe, expect, it } from "vitest";

const now = new Date("2026-11-27T02:00:00.000Z");

const openDraft: (overrides?: Partial<PostingFacts>) => PostingFacts = (
  overrides = {}
) => ({
  applicationCount: 0,
  applicationDeadline: new Date("2026-12-20T02:00:00.000Z"),
  companyId: "company-sample",
  filledSlots: 0,
  slots: 2,
  status: "draft",
  termState: "active",
  ...overrides,
});

describe("the publish block", () => {
  it("names no block for a draft that clears every rule", () => {
    expect(publishBlockOf(openDraft(), now)).toBeNull();
    expect(canPublishPosting(openDraft(), now)).toBeTruthy();
  });

  it("names the term when the term takes no new posting", () => {
    const block = publishBlockOf(openDraft({ termState: "closed" }), now);
    expect(block?.code).toBe("term_not_active");
    expect(block?.message).toBe("The term takes no new posting.");
  });

  it("names the deadline when it has passed", () => {
    const block = publishBlockOf(
      openDraft({ applicationDeadline: new Date("2026-11-26T02:00:00.000Z") }),
      now
    );

    expect(block?.code).toBe("deadline_passed");
    expect(block?.message).toBe("The deadline has passed.");
  });

  it("names the slot when the posting holds no free slot", () => {
    const block = publishBlockOf(openDraft({ filledSlots: 2 }), now);
    expect(block?.code).toBe("free_slot_missing");
    expect(block?.message).toBe("The posting holds no free slot.");
  });

  it("names the draft state when the posting is already published", () => {
    const block = publishBlockOf(openDraft({ status: "published" }), now);
    expect(block?.code).toBe("not_a_draft");
    expect(block?.message).toBe("The posting is not a draft.");
  });

  it("blocks a planned term and a closed posting", () => {
    const planned = openDraft({ termState: "planned" });
    const closed = openDraft({ status: "closed" });

    expect(publishBlockOf(planned, now)).toStrictEqual({
      code: "term_not_active",
      message: "The term takes no new posting.",
    });
    expect(canPublishPosting(planned, now)).toBeFalsy();

    expect(publishBlockOf(closed, now)).toStrictEqual({
      code: "not_a_draft",
      message: "The posting is not a draft.",
    });
    expect(canPublishPosting(closed, now)).toBeFalsy();

    expect(publishBlockCodes).toStrictEqual([
      "not_a_draft",
      "term_not_active",
      "deadline_passed",
      "free_slot_missing",
    ]);
  });
});
