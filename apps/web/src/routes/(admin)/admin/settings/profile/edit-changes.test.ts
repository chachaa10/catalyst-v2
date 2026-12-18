import { describe, expect, it } from "vite-plus/test";

import { profileEditChanges } from "./edit-changes.ts";

describe(profileEditChanges, () => {
  it("emits an old to new display name line when the name changed", () => {
    expect(profileEditChanges("Ada Lovelace", "Grace Hopper")).toStrictEqual([
      "Display name: Ada Lovelace → Grace Hopper",
    ]);
  });

  it("emits no line when the name is unchanged", () => {
    expect(profileEditChanges("Ada Lovelace", "Ada Lovelace")).toStrictEqual(
      []
    );
  });

  it("treats blank names as equal after trimming", () => {
    expect(profileEditChanges("", "   ")).toStrictEqual([]);
  });
});
