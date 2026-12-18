import { describe, expect, it } from "vite-plus/test";

import {
  verificationAssignChanges,
  verificationReassignChanges,
  verificationReopenChanges,
} from "./edit-changes";

describe("verification assign changes", () => {
  it("shows the old and new company manager names", () => {
    expect(
      verificationAssignChanges("Ada Lovelace", "Grace Hopper")
    ).toStrictEqual(["Company manager: Ada Lovelace → Grace Hopper"]);
  });

  it("shows an empty old value as a dash", () => {
    expect(verificationAssignChanges(null, "Grace Hopper")).toStrictEqual([
      "Company manager: — → Grace Hopper",
    ]);
  });

  it("omits the line when the company manager did not change", () => {
    expect(
      verificationAssignChanges("Grace Hopper", "Grace Hopper")
    ).toStrictEqual([]);
  });

  it("omits the line when the new manager name is unavailable", () => {
    expect(verificationAssignChanges("Ada Lovelace", null)).toStrictEqual([]);
  });

  it("shows reassign changes with the same label", () => {
    expect(
      verificationReassignChanges("Ada Lovelace", "Grace Hopper")
    ).toStrictEqual(["Company manager: Ada Lovelace → Grace Hopper"]);
    expect(
      verificationReassignChanges("Ada Lovelace", "Ada Lovelace")
    ).toStrictEqual([]);
  });
});

describe("verification reopen changes", () => {
  it("shows a humanized status change", () => {
    expect(verificationReopenChanges("rejected", "submitted")).toStrictEqual([
      "Status: Rejected → Submitted",
    ]);
  });

  it("humanizes multiword statuses without showing enum literals", () => {
    expect(
      verificationReopenChanges("closed_unapproved", "submitted")
    ).toStrictEqual(["Status: Closed unapproved → Submitted"]);
  });

  it("omits the line when the status did not change", () => {
    expect(verificationReopenChanges("submitted", "submitted")).toStrictEqual(
      []
    );
  });

  it("omits the line when the before status is unavailable", () => {
    expect(verificationReopenChanges(null, "submitted")).toStrictEqual([]);
  });
});
