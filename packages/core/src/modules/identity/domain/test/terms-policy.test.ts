import { termsToAccept } from "@core/modules/identity/domain/terms-policy";
import { describe, expect, it } from "vite-plus/test";

const terms = (version: string, effectiveDay: number, publishedDay = 1) => ({
  effectiveAt: new Date(Date.UTC(2026, 10, effectiveDay)),
  publishedAt: new Date(Date.UTC(2026, 10, publishedDay)),
  version,
});

const material = terms("3", 12);
const current = terms("4", 15);

describe("Terms acceptance", () => {
  it("does not block access before the school publishes effective Terms", () => {
    expect(termsToAccept(null, null, null)).toBeNull();
  });

  it("asks a new account to accept the current effective version", () => {
    expect(termsToAccept(current, material, null)).toStrictEqual(current);
  });

  it("does not ask an account to accept a nonmaterial change again", () => {
    expect(termsToAccept(current, material, material)).toBeNull();
  });

  it("does not let a nonmaterial release hide a missed material release", () => {
    expect(termsToAccept(current, material, terms("2", 7))).toStrictEqual(
      current
    );
  });

  it("accepts a more recent version for accounts that joined after a material change", () => {
    expect(termsToAccept(current, material, current)).toBeNull();
  });

  it("uses publication time when versions share an effective date", () => {
    expect(termsToAccept(current, material, terms("2", 12, 2))).toBeNull();
  });

  it("uses the version when the dates and the publication time match", () => {
    expect(termsToAccept(current, material, terms("4", 12))).toBeNull();
    expect(termsToAccept(current, material, terms("2", 12))).toStrictEqual(
      current
    );
  });
});
