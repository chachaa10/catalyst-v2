import { describe, expect, it } from "vitest";

import {
  clearanceDocumentRules,
  checkFolderInput,
} from "../src/lib/ojt/clearance";

const pdf = (name: string, size = 2048): File =>
  new File([new Uint8Array(size)], name, { type: "application/pdf" });

const files = () => ({
  companyAcceptance: pdf("acceptance.pdf"),
  memorandum: pdf("moa.pdf"),
  statementOfCoResponsibility: pdf("scr.pdf"),
});

const complete = () => ({
  ...files(),
  outsideCompanyAddress: "",
  outsideCompanyName: "",
  route: "portal",
});

describe("the initial folder document rules", () => {
  it("names the three items, their rule, and their template kind", () => {
    expect(clearanceDocumentRules.map((row) => row.kind)).toEqual([
      "company_acceptance",
      "memorandum_of_agreement",
      "statement_of_co_responsibility",
    ]);
    for (const row of clearanceDocumentRules) {
      expect(row.rule.length).toBeGreaterThan(20);
      expect(row.templateKind.length).toBeGreaterThan(5);
    }
  });
});

describe("the initial folder check", () => {
  it("keeps the route values when the outside fields are missing", () => {
    const result = checkFolderInput(
      {
        ...files(),
        outsideCompanyAddress: "",
        outsideCompanyName: "Mabini Trading",
        route: "outside",
      },
      { hasAcceptedOffer: false }
    );

    expect(result.ok).toBe(false);
    expect(result.values).toEqual({
      outsideCompanyAddress: "",
      outsideCompanyName: "Mabini Trading",
      route: "outside",
    });
    expect(result.fieldErrors.outsideCompanyName).toBeUndefined();
    expect(result.fieldErrors.outsideCompanyAddress).toBe(
      "Enter the outside company address."
    );
  });

  it("shows every file error beside its own field", () => {
    const result = checkFolderInput(
      {
        ...complete(),
        companyAcceptance: null,
        memorandum: new File([new Uint8Array(2048)], "moa.png", {
          type: "image/png",
        }),
        statementOfCoResponsibility: pdf("scr.pdf", 10 * 1024 * 1024 + 1),
      },
      { hasAcceptedOffer: true }
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors.companyAcceptance).toBe(
      "Choose the signed company acceptance form."
    );
    expect(result.fieldErrors.memorandum).toBe("Choose a PDF file.");
    expect(result.fieldErrors.statementOfCoResponsibility).toBe(
      "The file is larger than 10 MB."
    );
  });

  it("needs an accepted Catalyst offer on the portal route", () => {
    const result = checkFolderInput(complete(), { hasAcceptedOffer: false });

    expect(result.ok).toBe(false);
    expect(result.fieldErrors.route).toBe(
      "Accept a Catalyst offer before you send this folder, or choose an outside company."
    );
  });

  it("accepts the full portal set and the full outside set", () => {
    const portal = checkFolderInput(complete(), { hasAcceptedOffer: true });
    expect(portal.ok).toBe(true);
    expect(portal.fieldErrors).toEqual({});
    expect(portal.files?.companyAcceptance.name).toBe("acceptance.pdf");

    const outside = checkFolderInput(
      {
        ...files(),
        outsideCompanyAddress: "9 Mabini Street, Cebu City",
        outsideCompanyName: "Mabini Trading",
        route: "outside",
      },
      { hasAcceptedOffer: false }
    );
    expect(outside.ok).toBe(true);
    expect(outside.values.route).toBe("outside");
  });
});
