import { describe, expect, it } from "vite-plus/test";

import {
  editLockOf,
  publishBlockFixFor,
} from "@/lib/features/ojt/posting-guidance";

describe("the publish block fix", () => {
  it("names the deadline fix and the slot fix", () => {
    expect(publishBlockFixFor("deadline_passed")).toBe(
      "Set a later application deadline, then publish."
    );
    expect(publishBlockFixFor("free_slot_missing")).toBe(
      "Add one slot or more, then publish."
    );
  });

  it("names the term fix and the draft fix", () => {
    expect(publishBlockFixFor("term_not_active")).toBe(
      "Wait for the school to open the term."
    );
    expect(publishBlockFixFor("not_a_draft")).toBe("Open a draft posting.");
  });

  it("falls back to one fix for every unknown block", () => {
    expect(publishBlockFixFor("some_new_block")).toBe(
      "Check the company and the posting, then publish again."
    );
    expect(publishBlockFixFor("another_new_block")).toBe(
      "Check the company and the posting, then publish again."
    );
  });
});

describe("the edit lock", () => {
  it("stays open before the first application", () => {
    const lock = editLockOf({ applicationCount: 0, status: "draft" });
    expect(lock.locked).toBeFalsy();
    expect(lock.stillAllowed).toStrictEqual([]);
  });

  it("locks after the first application", () => {
    const lock = editLockOf({ applicationCount: 1, status: "published" });
    expect(lock.locked).toBeTruthy();
    expect(lock.stillAllowed.length).toBeGreaterThan(0);
  });

  it("locks a closed posting", () => {
    const lock = editLockOf({ applicationCount: 0, status: "closed" });
    expect(lock.locked).toBeTruthy();
    expect(lock.stillAllowed.length).toBeGreaterThan(0);
  });

  it("distinguishes the closed lock from the first-application lock", () => {
    const closed = editLockOf({ applicationCount: 0, status: "closed" });

    const firstApplication = editLockOf({
      applicationCount: 1,
      status: "published",
    });

    expect(closed.locked).toBeTruthy();
    expect(firstApplication.locked).toBeTruthy();
    expect(closed.reason).not.toBe(firstApplication.reason);
    expect(closed.stillAllowed).not.toStrictEqual(
      firstApplication.stillAllowed
    );
  });
});
