import { describe, expect, it } from "vite-plus/test";

import { studentBatchSummary } from "./student-batch-summary.ts";

describe(studentBatchSummary, () => {
  it("uses singular account and email when each count is one", () => {
    expect(studentBatchSummary({ created: 1, mailed: 1, skipped: 0 })).toBe(
      "1 account created. 1 email sent. 0 skipped."
    );
  });

  it("uses plural accounts when the count is more than one", () => {
    expect(studentBatchSummary({ created: 2, mailed: 3, skipped: 1 })).toBe(
      "2 accounts created. 3 emails sent. 1 skipped."
    );
  });
});
