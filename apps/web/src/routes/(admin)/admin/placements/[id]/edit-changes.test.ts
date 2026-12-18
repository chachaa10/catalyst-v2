import { describe, expect, it } from "vite-plus/test";

import {
  placementEndChanges,
  placementReassignChanges,
} from "./edit-changes.ts";

describe(placementEndChanges, () => {
  it("emits a humanized old to new end date line", () => {
    expect(placementEndChanges("2031-08-16", "2031-08-17")).toStrictEqual([
      "End date: Aug 16, 2031 → Aug 17, 2031",
    ]);
  });

  it("emits no line when the end date is unchanged", () => {
    expect(placementEndChanges("2031-08-17", "2031-08-17")).toStrictEqual([]);
  });
});

describe(placementReassignChanges, () => {
  it("emits an old to new adviser line", () => {
    expect(
      placementReassignChanges("Ada Lovelace", "Grace Hopper")
    ).toStrictEqual(["Adviser: Ada Lovelace → Grace Hopper"]);
  });

  it("emits no line when the adviser is unchanged", () => {
    expect(
      placementReassignChanges("Ada Lovelace", "Ada Lovelace")
    ).toStrictEqual([]);
  });
});
