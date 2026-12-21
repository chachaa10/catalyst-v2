import {
  overlapsAnyTerm,
  termOverlapMessage,
  termsOverlap,
} from "@core/modules/academics/domain/academics";
import { describe, expect, it } from "vite-plus/test";

describe("Term overlap", () => {
  it("flags a range that starts inside an existing term", () => {
    expect(
      termsOverlap("2026-09-01", "2026-12-01", "2026-08-01", "2026-12-31")
    ).toBeTruthy();
  });

  it("flags a range that ends inside an existing term", () => {
    expect(
      termsOverlap("2026-06-01", "2026-09-01", "2026-08-01", "2026-12-31")
    ).toBeTruthy();
  });

  it("flags a range that contains an existing term", () => {
    expect(
      termsOverlap("2026-07-01", "2027-01-31", "2026-08-01", "2026-12-31")
    ).toBeTruthy();
  });

  it("flags identical ranges", () => {
    expect(
      termsOverlap("2026-08-01", "2026-12-31", "2026-08-01", "2026-12-31")
    ).toBeTruthy();
  });

  it("accepts adjacent ranges where one starts the day after the other ends", () => {
    expect(
      termsOverlap("2027-01-01", "2027-04-30", "2026-08-01", "2026-12-31")
    ).toBeFalsy();
    expect(
      termsOverlap("2026-04-01", "2026-07-31", "2026-08-01", "2026-12-31")
    ).toBeFalsy();
  });

  it("shares an inclusive date range", () => {
    expect(
      termsOverlap("2026-12-31", "2027-03-31", "2026-08-01", "2026-12-31")
    ).toBeTruthy();
  });

  it("exposes a friendly message", () => {
    expect(termOverlapMessage).toBe("Term dates overlap an existing term.");
  });

  it("reports an overlap against a list of term ranges", () => {
    expect(
      overlapsAnyTerm("2026-09-01", "2026-12-01", [
        { endsAt: "2026-12-31", id: "a", startsAt: "2026-08-01" },
      ])
    ).toBeTruthy();
  });

  it("accepts an adjacent range against a list of term ranges", () => {
    expect(
      overlapsAnyTerm("2027-01-01", "2027-04-30", [
        { endsAt: "2026-12-31", id: "a", startsAt: "2026-08-01" },
      ])
    ).toBeFalsy();
  });

  it("does not report an overlap when either date is missing", () => {
    const ranges = [{ endsAt: "2026-12-31", id: "a", startsAt: "2026-08-01" }];

    expect(overlapsAnyTerm("", "2026-12-01", ranges)).toBeFalsy();
    expect(overlapsAnyTerm("2026-09-01", "", ranges)).toBeFalsy();
  });
});
