import { describe, expect, it } from "vite-plus/test";

import {
  sectionCourseArchiveChanges,
  sectionCourseReassignChanges,
  sectionCourseRestoreChanges,
} from "./edit-changes";

describe("section course reassign changes", () => {
  it("shows the old and new adviser names", () => {
    expect(
      sectionCourseReassignChanges("Ada Lovelace", "Grace Hopper")
    ).toStrictEqual(["Adviser: Ada Lovelace → Grace Hopper"]);
  });

  it("shows an empty old value as a dash", () => {
    expect(sectionCourseReassignChanges(null, "Grace Hopper")).toStrictEqual([
      "Adviser: — → Grace Hopper",
    ]);
  });

  it("omits the line when the adviser did not change", () => {
    expect(
      sectionCourseReassignChanges("Grace Hopper", "Grace Hopper")
    ).toStrictEqual([]);
  });

  it("omits the line when the new adviser name is unavailable", () => {
    expect(sectionCourseReassignChanges("Ada Lovelace", null)).toStrictEqual(
      []
    );
  });
});

describe("section course archive changes", () => {
  it("shows the status change from active to archived", () => {
    expect(sectionCourseArchiveChanges(false)).toStrictEqual([
      "Status: Active → Archived",
    ]);
  });

  it("omits the line when the section course was already archived", () => {
    expect(sectionCourseArchiveChanges(true)).toStrictEqual([]);
  });
});

describe("section course restore changes", () => {
  it("shows the status change from archived to active", () => {
    expect(sectionCourseRestoreChanges(true)).toStrictEqual([
      "Status: Archived → Active",
    ]);
  });

  it("omits the line when the section course was already active", () => {
    expect(sectionCourseRestoreChanges(false)).toStrictEqual([]);
  });
});
