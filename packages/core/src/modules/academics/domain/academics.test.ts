import {
  normalizeSectionCode,
  sectionCodeFor,
  sectionYearLevel,
  termIdentityFor,
  termRangeTooShort,
} from "@core/modules/academics/domain/academics";
import { describe, expect, it } from "vite-plus/test";

describe("Term identity", () => {
  it("generates a first semester identity for an August start", () => {
    expect(termIdentityFor("2026-08-15", "first")).toStrictEqual({
      academicYear: "2026-2027",
      code: "2026-2027-1st",
      name: "2026-2027 A.Y. First Semester",
    });
  });

  it("generates a second semester identity for a January start", () => {
    expect(termIdentityFor("2027-01-11", "second")).toStrictEqual({
      academicYear: "2026-2027",
      code: "2026-2027-2nd",
      name: "2026-2027 A.Y. Second Semester",
    });
  });

  it("generates a mid year identity for an April start", () => {
    expect(termIdentityFor("2027-04-01", "summer")).toStrictEqual({
      academicYear: "2026-2027",
      code: "2026-2027-Mid",
      name: "2026-2027 A.Y. Mid Year",
    });
  });

  it("keeps a May start in the previous academic year", () => {
    expect(termIdentityFor("2027-05-31", "summer")).toStrictEqual({
      academicYear: "2026-2027",
      code: "2026-2027-Mid",
      name: "2026-2027 A.Y. Mid Year",
    });
  });

  it("starts a new academic year for a June start", () => {
    expect(termIdentityFor("2027-06-01", "first")).toStrictEqual({
      academicYear: "2027-2028",
      code: "2027-2028-1st",
      name: "2027-2028 A.Y. First Semester",
    });
  });

  it("returns null for an invalid date string", () => {
    expect(termIdentityFor("not-a-date", "first")).toBeNull();
    expect(termIdentityFor("2027-02-30", "first")).toBeNull();
    expect(termIdentityFor("2027-13-01", "first")).toBeNull();
  });
});

describe("Term range", () => {
  it("accepts a range of exactly three months", () => {
    expect(termRangeTooShort("2027-08-16", "2027-11-16")).toBeFalsy();
  });

  it("rejects a range one day short of three months", () => {
    expect(termRangeTooShort("2027-08-16", "2027-11-15")).toBeTruthy();
  });

  it("clamps the earliest end date to the last day of a shorter month", () => {
    expect(termRangeTooShort("2027-01-31", "2027-04-30")).toBeFalsy();
    expect(termRangeTooShort("2027-01-31", "2027-04-29")).toBeTruthy();
  });

  it("adds three months across the year boundary", () => {
    expect(termRangeTooShort("2027-11-15", "2028-02-15")).toBeFalsy();
    expect(termRangeTooShort("2027-11-15", "2028-02-14")).toBeTruthy();
  });

  it("rejects an end date before the start date", () => {
    expect(termRangeTooShort("2027-08-16", "2027-08-15")).toBeTruthy();
  });

  it("rejects equal start and end dates", () => {
    expect(termRangeTooShort("2027-08-16", "2027-08-16")).toBeTruthy();
  });

  it("does not flag a range when a date cannot be parsed", () => {
    expect(termRangeTooShort("", "2027-11-16")).toBeFalsy();
    expect(termRangeTooShort("2027-08-16", "")).toBeFalsy();
    expect(termRangeTooShort("not-a-date", "2027-11-16")).toBeFalsy();
    expect(termRangeTooShort("2027-08-16", "not-a-date")).toBeFalsy();
  });
});

describe("Section code", () => {
  it("generates a code from abbreviation, year level and letter", () => {
    expect(sectionCodeFor("BSCE", 3, "a")).toBe("BSCE3A");
  });

  it("normalizes a mixed case abbreviation", () => {
    expect(sectionCodeFor("BEEd", 4, "B")).toBe("BEED4B");
  });

  it("uppercases a lowercase letter", () => {
    expect(sectionCodeFor("BSCE", 3, "b")).toBe("BSCE3B");
  });

  it("normalizes whitespace and hyphens in a code", () => {
    expect(normalizeSectionCode(" bsce-3 a ")).toBe("BSCE3A");
  });

  it("reads the year level from a code", () => {
    expect(sectionYearLevel("BSCE3A")).toBe(3);
    expect(sectionYearLevel("BEED4B")).toBe(4);
    expect(sectionYearLevel("BSCEA")).toBeNull();
  });
});
