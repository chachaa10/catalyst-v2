import { describe, expect, it } from "vite-plus/test";

import { copyHrefFor, weekStartFor } from "./helpers.ts";

describe("journal week links", () => {
  it("keeps Sunday entries in the Sunday-to-Saturday week", () => {
    expect(weekStartFor("2026-11-01")).toBe("2026-11-01");
    expect(weekStartFor("2026-11-07")).toBe("2026-11-01");
  });

  it("points a Sunday journal copy link at the same week", () => {
    expect(copyHrefFor("entry-1", "2026-11-01")).toBe(
      "/student/war?week=2026-11-01&copyJournal=entry-1"
    );
  });

  it("keeps an invalid date unchanged", () => {
    expect(weekStartFor("not-a-date")).toBe("not-a-date");
  });
});
