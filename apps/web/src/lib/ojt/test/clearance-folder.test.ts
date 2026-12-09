import { describe, expect, it } from "vitest";

import {
  clearanceDocumentRules,
  checkFolderInput,
  folderFileProblem,
} from "@/lib/ojt/clearance";

const pdf = (name: string, size = 2048) =>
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
    expect(clearanceDocumentRules.map((row) => row.kind)).toStrictEqual([
      "company_acceptance",
      "memorandum_of_agreement",
      "statement_of_co_responsibility",
    ]);

    expect(clearanceDocumentRules.map((row) => row.templateKind)).toStrictEqual(
      [
        "company_acceptance",
        "memorandum_of_agreement",
        "statement_of_co_responsibility",
      ]
    );
    expect(clearanceDocumentRules.map((row) => row.rule)).toStrictEqual([
      "The company representative signs the form. The student fills the name and keeps the paper copy. The date on this form is not clearance to start.",
      "The company and the school sign the school draft. A notary seals it outside Catalyst. Do not change the terms or the hours in the draft.",
      "The student and the parent or guardian sign on paper. The attorney seal applies. The form does not allow an electronic signature.",
    ]);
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

    expect(result.ok).toBeFalsy();
    expect(result.values).toStrictEqual({
      outsideCompanyAddress: "",
      outsideCompanyName: "Mabini Trading",
      route: "outside",
    });
    expect(result.fieldErrors["outsideCompanyName"]).toBeUndefined();
    expect(result.fieldErrors["outsideCompanyAddress"]).toBe(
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

    expect(result.ok).toBeFalsy();
    expect(result.fieldErrors["companyAcceptance"]).toBe(
      "Choose the signed company acceptance form."
    );
    expect(result.fieldErrors["memorandum"]).toBe("Choose a PDF file.");
    expect(result.fieldErrors["statementOfCoResponsibility"]).toBe(
      "The file is larger than 10 MB."
    );
  });

  it("needs an accepted Catalyst offer on the portal route", () => {
    const result = checkFolderInput(complete(), { hasAcceptedOffer: false });

    expect(result.ok).toBeFalsy();
    expect(result.fieldErrors["route"]).toBe(
      "Accept a Catalyst offer before you send this folder, or choose an outside company."
    );
  });

  it("accepts the full portal set and the full outside set", () => {
    const portal = checkFolderInput(complete(), { hasAcceptedOffer: true });
    expect(portal.ok).toBeTruthy();
    expect(portal.fieldErrors).toStrictEqual({});
    expect(portal.files.companyAcceptance?.name).toBe("acceptance.pdf");

    const outside = checkFolderInput(
      {
        ...files(),
        outsideCompanyAddress: "9 Mabini Street, Cebu City",
        outsideCompanyName: "Mabini Trading",
        route: "outside",
      },
      { hasAcceptedOffer: false }
    );

    expect(outside.ok).toBeTruthy();
    expect(outside.values.route).toBe("outside");
  });

  it("needs no new file for a slot that the saved draft holds", () => {
    const result = checkFolderInput(
      {
        companyAcceptance: null,
        memorandum: null,
        outsideCompanyAddress: "9 Mabini Street, Cebu City",
        outsideCompanyName: "Mabini Trading",
        route: "outside",
        statementOfCoResponsibility: null,
      },
      {
        hasAcceptedOffer: false,
        kept: [
          "companyAcceptance",
          "memorandum",
          "statementOfCoResponsibility",
        ],
      }
    );

    expect(result.ok).toBeTruthy();
    expect(result.fieldErrors).toStrictEqual({});
    expect(result.files).toStrictEqual({
      companyAcceptance: null,
      memorandum: null,
      statementOfCoResponsibility: null,
    });
  });

  it("asks for a file in each slot that the saved draft does not hold", () => {
    const result = checkFolderInput(
      {
        companyAcceptance: null,
        memorandum: null,
        outsideCompanyAddress: "",
        outsideCompanyName: "",
        route: "portal",
        statementOfCoResponsibility: null,
      },
      {
        hasAcceptedOffer: true,
        kept: ["companyAcceptance"],
      }
    );

    expect(result.ok).toBeFalsy();
    expect(result.fieldErrors["companyAcceptance"]).toBeUndefined();
    expect(result.fieldErrors["memorandum"]).toBe("Choose the sealed MOA.");
    expect(result.fieldErrors["statementOfCoResponsibility"]).toBe(
      "Choose the sealed SCR."
    );
  });

  it("names the problem of one chosen file on its own slot", () => {
    expect(
      folderFileProblem(
        new File([new Uint8Array(2048)], "moa.png", { type: "image/png" }),
        "memorandum"
      )
    ).toBe("Choose a PDF file.");
    expect(folderFileProblem(pdf("moa.pdf"), "memorandum")).toBeNull();
  });
});
