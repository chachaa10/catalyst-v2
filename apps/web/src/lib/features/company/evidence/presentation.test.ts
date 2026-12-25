import { describe, expect, it } from "vite-plus/test";

import {
  acceptForFormats,
  companyOptionsFrom,
  evidenceApplicabilityLabel,
  evidenceFormatLabel,
  evidencePreviewHref,
  evidenceStatusLabel,
  ruleOptionsFrom,
} from "./presentation.ts";

describe("evidence presentation", () => {
  it("maps every evidence status to a readable label", () => {
    expect(evidenceStatusLabel("awaiting_evidence")).toBe("Awaiting evidence");
    expect(evidenceStatusLabel("correction_review")).toBe(
      "Correction under review"
    );
    expect(evidenceStatusLabel("grace_period")).toBe("Renewal grace period");
    expect(evidenceStatusLabel("under_review")).toBe("Under review");
    expect(evidenceStatusLabel("some_new_state")).toBe("Some new state");
  });

  it("maps applicability labels without enum literals", () => {
    expect(evidenceApplicabilityLabel("new_application")).toBe(
      "New applications"
    );
    expect(evidenceApplicabilityLabel("existing_company")).toBe(
      "Existing companies"
    );
    expect(evidenceApplicabilityLabel("all")).toBe("All companies");
  });

  it("maps formats and input accept types", () => {
    expect(evidenceFormatLabel("JPEG,PNG")).toBe("JPEG and PNG");
    expect(evidenceFormatLabel("PNG")).toBe("PNG");
    expect(acceptForFormats("JPEG,PNG")).toBe("image/jpeg,image/png");
  });

  it("builds option lists and preview links", () => {
    expect(
      companyOptionsFrom([{ id: "7", name: "Cedar Evidence Co" }])
    ).toStrictEqual([{ label: "Cedar Evidence Co", value: "7" }]);
    expect(
      ruleOptionsFrom([{ id: "3", name: "Permit", version: 2 }])
    ).toStrictEqual([{ label: "Permit version 2", value: "3" }]);
    expect(evidencePreviewHref("/auditor/evidence/preview", "REN-1", 4)).toBe(
      "/auditor/evidence/preview?reference=REN-1&revision=4"
    );
  });
});
