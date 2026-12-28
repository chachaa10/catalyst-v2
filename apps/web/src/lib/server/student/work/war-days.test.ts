import { warDraftFormSchema } from "@catalyst-v2/core/ojt-records";
import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { daysFromForm } from "./war-days.ts";

const decodeMarkers = (...markers: string[]) => {
  const form = new FormData();

  for (const marker of markers) {
    form.append("status_2026-12-06", marker);
  }

  return Schema.decodeUnknownOption(warDraftFormSchema)({
    days: daysFromForm(form),
    weekStart: "2026-12-06",
  });
};

describe("weekly report attendance markers", () => {
  it("preserves holidays and explicit clears", () => {
    expect(decodeMarkers("holiday")).toMatchObject({
      value: { days: [{ status: "holiday" }] },
    });
    expect(decodeMarkers("")).toMatchObject({
      value: { days: [{ status: null }] },
    });
  });

  it("rejects unknown and repeated markers", () => {
    expect(decodeMarkers("unknown")).toMatchObject({ _tag: "None" });
    expect(decodeMarkers("worked", "no_duty")).toMatchObject({ _tag: "None" });
  });
});
