import { publishBlockCodes } from "@catalyst-v2/core/internships";
import { describe, expect, it } from "vitest";

import { editLockOf, publishBlockFixFor } from "@/lib/ojt/posting-guidance";

describe("the publish block fix", () => {
  it("holds a fix for every block that the server can name", () => {
    for (const code of publishBlockCodes) {
      const fix = publishBlockFixFor(code);
      expect(fix.length).toBeGreaterThan(0);

      expect(fix).not.toContain(code);
    }
  });

  it("names the deadline change and the slot change", () => {
    expect(publishBlockFixFor("deadline_passed")).toBe(
      "Set a later application deadline, then publish."
    );
    expect(publishBlockFixFor("free_slot_missing")).toBe(
      "Add one slot or more, then publish."
    );
  });

  it("names the company screen for a recruitment block", () => {
    expect(publishBlockFixFor("term_not_active")).toBe(
      "Wait for the school to open the term."
    );
    expect(publishBlockFixFor("not_a_draft")).toBe("Open a draft posting.");
  });

  it("falls back to the company screen for an unknown block", () => {
    expect(publishBlockFixFor("some_new_block")).toBe(
      "Check the company and the posting, then publish again."
    );
  });
});

describe("the edit lock", () => {
  it("stays open before the first application", () => {
    const lock = editLockOf({ applicationCount: 0, status: "draft" });
    expect(lock.locked).toBeFalsy();
    expect(lock.reason).toBe("");
    expect(lock.stillAllowed).toStrictEqual([]);
  });

  it("explains the lock after the first application and what remains", () => {
    const lock = editLockOf({ applicationCount: 1, status: "published" });
    expect(lock.locked).toBeTruthy();
    expect(lock.reason).toBe("The first application locks the edit.");
    expect(lock.stillAllowed).toStrictEqual([
      "Read the posting as students see it.",
      "Answer the applications that arrived.",
      "Close the posting with a reason.",
      "Open a new posting for a new period.",
    ]);
  });

  it("explains a closed posting and what remains", () => {
    const lock = editLockOf({ applicationCount: 0, status: "closed" });
    expect(lock.locked).toBeTruthy();
    expect(lock.reason).toBe("A closed posting does not change.");
    expect(lock.stillAllowed).toStrictEqual([
      "Read the posting and its close reason.",
      "Reopen it before the deadline while the term is active.",
      "Open a new posting for a new period.",
    ]);
  });
});
