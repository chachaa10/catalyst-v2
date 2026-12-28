import { describe, expect, it } from "vite-plus/test";

import {
  normalizedTemplateVariant,
  ojtTemplateLabel,
  templateVariantAllowed,
} from "./ojt-template";

describe("ojt template variants", () => {
  it("normalizes endorsement variants to general or named", () => {
    expect(normalizedTemplateVariant("endorsement_letter", null)).toBe(
      "general"
    );
    expect(normalizedTemplateVariant("endorsement_letter", undefined)).toBe(
      "general"
    );
    expect(normalizedTemplateVariant("endorsement_letter", "general")).toBe(
      "general"
    );
    expect(normalizedTemplateVariant("endorsement_letter", "named")).toBe(
      "named"
    );
  });

  it("keeps non-endorsement variants null", () => {
    expect(
      normalizedTemplateVariant("memorandum_of_agreement", "named")
    ).toBeNull();

    expect(
      normalizedTemplateVariant("company_acceptance", "general")
    ).toBeNull();
  });

  it("validates endorsement variants only", () => {
    expect(templateVariantAllowed("endorsement_letter", null)).toBeTruthy();

    expect(
      templateVariantAllowed("endorsement_letter", "general")
    ).toBeTruthy();

    expect(templateVariantAllowed("endorsement_letter", "named")).toBeTruthy();

    expect(templateVariantAllowed("endorsement_letter", "other")).toBeFalsy();

    expect(
      templateVariantAllowed("memorandum_of_agreement", "other")
    ).toBeTruthy();
  });

  it("labels endorsement variants distinctly", () => {
    expect(ojtTemplateLabel("endorsement_letter", "general")).toBe(
      "General endorsement letter"
    );
    expect(ojtTemplateLabel("endorsement_letter", "named")).toBe(
      "Named endorsement letter"
    );
    expect(ojtTemplateLabel("memorandum_of_agreement", null)).toBe("MOA");
  });
});
