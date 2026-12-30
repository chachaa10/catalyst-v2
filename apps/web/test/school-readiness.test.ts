import { describe, expect, it } from "vite-plus/test";

import {
  reviewSchoolEvidence,
  requirements,
} from "../../../scripts/school-readiness";

describe("School release evidence", () => {
  it("holds a complete synthetic review when the retention approval is removed", () => {
    const complete = Object.fromEntries(
      Object.keys(requirements).map((key) => [
        key,
        {
          status: "approved",
          reference: `synthetic-${key}`,
          approver: "Test reviewer",
          date: "2020-12-30",
        },
      ])
    );

    expect(reviewSchoolEvidence(complete).status).toBe("ready for review");

    const archived = reviewSchoolEvidence({
      ...complete,
      terms: {
        status: "approved",
        reference: "docs/requirements/archive/Catalyst-Terms-and-Conditions.md",
        approver: "Reviewer",
        date: "2020-01-01",
      },
    });

    expect(archived.missing.map((row) => row.key)).toStrictEqual(["terms"]);
    delete complete["retention"];
    expect(reviewSchoolEvidence(complete)).toStrictEqual({
      status: "hold",
      missing: [
        {
          key: "retention",
          owner: "School records officer and DPO",
          evidence: "Approved retention and disposal schedule",
        },
      ],
    });
  });
});
