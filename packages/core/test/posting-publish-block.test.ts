/**
 * Ticket #40. The publish block.
 *
 * A draft publishes only when the term is active, the deadline is in the
 * future, and a slot is free. A failure names the exact block, so the employer
 * knows what to change. The draft stays a draft.
 */
import { describe, expect, it } from "vitest";

import {
  canPublishPosting,
  publishBlockCodes,
  publishBlockOf,
} from "../src/modules/internships/internships.public";
import type { PostingFacts } from "../src/modules/internships/internships.public";

const now = new Date("2026-11-27T02:00:00.000Z");

/** A draft that clears every rule. Each test breaks one rule only. */
const openDraft = (overrides: Partial<PostingFacts> = {}): PostingFacts => ({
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
    expect(canPublishPosting(openDraft(), now)).toBe(true);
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

  it("holds one code and one message for each block", () => {
    expect(publishBlockCodes).toHaveLength(4);
    // The gate and the block read the same rules, so they never disagree.
    const cases: PostingFacts[] = [
      openDraft(),
      openDraft({ termState: "planned" }),
      openDraft({ applicationDeadline: new Date("2026-11-01T00:00:00.000Z") }),
      openDraft({ filledSlots: 2 }),
      openDraft({ status: "published" }),
      openDraft({ status: "closed" }),
    ];
    for (const facts of cases) {
      expect(publishBlockOf(facts, now) === null).toBe(
        canPublishPosting(facts, now)
      );
    }
  });
});
