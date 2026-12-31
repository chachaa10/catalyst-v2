import { describe, expect, it } from "vite-plus/test";

import {
  authorityActionLabel,
  authorityChange,
  authorityFieldLabel,
  authorityFieldOptions,
  authorityValueLimit,
} from "./authority-presentation.ts";

describe("authority presentation", () => {
  it("labels fields and derives limits", () => {
    expect(authorityFieldLabel("registeredName")).toBe("Legal name");
    expect(authorityFieldLabel("custom_field")).toBe("Custom field");
    expect(authorityValueLimit("address")).toBe(500);
    expect(authorityValueLimit("email")).toBe(254);
    expect(authorityValueLimit("jobTitle")).toBe(100);
  });

  it("derives student and representative field options", () => {
    expect(authorityFieldOptions(true).map((item) => item.value)).toStrictEqual(
      ["address", "registeredName"]
    );
    expect(
      authorityFieldOptions(false).map((item) => item.value)
    ).toStrictEqual([
      "address",
      "registeredName",
      "fullName",
      "jobTitle",
      "email",
    ]);
  });

  it("derives the correction change predicate", () => {
    expect(authorityChange(true, false)).toBeTruthy();
    expect(authorityChange(false, true)).toBeTruthy();
    expect(authorityChange(false, false)).toBeFalsy();
  });

  it("derives action labels from pending and change state", () => {
    expect(
      authorityActionLabel({
        change: true,
        pending: "submit",
        represented: true,
      })
    ).toBe("Submitting…");
    expect(
      authorityActionLabel({ change: true, pending: "", represented: true })
    ).toBe("Submit correction");
    expect(
      authorityActionLabel({ change: false, pending: "", represented: true })
    ).toBe("Request replacement");
    expect(
      authorityActionLabel({ change: false, pending: "", represented: false })
    ).toBe("Claim company");
  });
});
