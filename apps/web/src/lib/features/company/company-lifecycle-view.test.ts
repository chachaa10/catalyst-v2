import { describe, expect, it } from "vite-plus/test";

import {
  companyActionLabel,
  companyRestrictionLabels,
  companyStatusLabel,
  companyStatusTone,
  formatManilaDateTime,
  restorationDescription,
} from "./company-lifecycle-view.js";

describe("company lifecycle presentation", () => {
  it("maps company states to labels and tones", () => {
    const labels = {
      archived: "Archived",
      needs_revision: "Needs revision",
      pending_verification: "Pending verification",
      rejected: "Rejected",
      verified: "Verified",
    };

    expect(
      ["verified", "pending_verification", "unknown"].map((status) =>
        companyStatusLabel(labels, status)
      )
    ).toStrictEqual(["Verified", "Pending verification", "unknown"]);
    expect(
      ["verified", "rejected", "needs_revision", "archived"].map(
        companyStatusTone
      )
    ).toStrictEqual(["success", "danger", "warning", "neutral"]);
  });

  it("lists separate restrictions", () => {
    expect(
      companyRestrictionLabels({
        evidenceRestricted: true,
        postingTakedowns: 2,
        suspended: true,
      })
    ).toStrictEqual([
      "Suspended",
      "2 active posting takedowns",
      "Evidence restricted",
    ]);
    expect(
      companyRestrictionLabels({
        evidenceRestricted: false,
        postingTakedowns: 1,
      })
    ).toStrictEqual(["1 active posting takedown"]);
    expect(
      companyRestrictionLabels({
        evidenceRestricted: false,
        postingTakedowns: 0,
      })
    ).toStrictEqual([]);
  });

  it("describes restoration with evidence gaps or reused approval", () => {
    expect(
      restorationDescription({
        evidenceGaps: [
          {
            message: "Company Acceptance Form is missing.",
            name: "Company Acceptance Form",
            reason: "missing",
          },
        ],
        name: "Acme Corp",
      })
    ).toBe(
      "Restoring Acme Corp requests only missing, expired, or outdated evidence: Company Acceptance Form is missing. Separate restrictions remain in place."
    );
    expect(
      restorationDescription({
        evidenceGaps: [{ name: "Insurance", reason: "expired" }],
        name: "Acme Corp",
      })
    ).toContain("Insurance (expired)");
    expect(
      restorationDescription({ evidenceGaps: [], name: "Acme Corp" })
    ).toBe(
      "Restoring Acme Corp reuses the previous approval because all applicable evidence is valid. Separate restrictions remain in place."
    );
  });

  it("formats Manila dates and missing values", () => {
    expect(formatManilaDateTime(null)).toBe("Not recorded");
    expect(formatManilaDateTime(undefined)).toBe("Not recorded");
    expect(formatManilaDateTime("2026-06-01T00:00:00.000Z")).toContain("2026");
  });

  it("labels known and unknown history actions", () => {
    expect(companyActionLabel("company.archive")).toBe("Company archived");
    expect(companyActionLabel("verification.registration.revision")).toBe(
      "Registration returned for correction"
    );
    expect(companyActionLabel("company.some_new_event")).toBe("Some new event");
  });
});
