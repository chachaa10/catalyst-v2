import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { warDayStatusKeys } from "./domain/war-report";
import {
  decideWarBatchSchema,
  reopenWarSchema,
  reviewTimeRecordSchema,
  warDayEntrySchema,
} from "./war.contract";

const decode = <A>(schema: Schema.Codec<A, unknown>) =>
  Schema.decodeUnknownOption(schema);

describe("war contract", () => {
  it("accepts every domain day status including holidays", () => {
    for (const status of warDayStatusKeys) {
      const decoded = decode(warDayEntrySchema)({
        accomplishments: "Completed the assigned tasks.",
        status,
        workDate: "2026-12-07",
      });

      expect(decoded).toMatchObject({ _tag: "Some" });
    }
  });

  it("rejects an unknown day status", () => {
    const decoded = decode(warDayEntrySchema)({
      accomplishments: "Completed the assigned tasks.",
      status: "sick_leave",
      workDate: "2026-12-07",
    });

    expect(decoded).toMatchObject({ _tag: "None" });
  });

  it("decodes batch printed totals by submission", () => {
    const decoded = decode(decideWarBatchSchema)({
      decision: "record",
      recordedMinutes: { "submission-one": "480" },
      submissionIds: ["submission-one"],
    });

    expect(decoded).toMatchObject({
      _tag: "Some",
      value: {
        recordedMinutes: { "submission-one": 480 },
      },
    });
  });

  it("decodes reopen reasons and time record corrections", () => {
    const reopen = decode(reopenWarSchema)({
      reason: "Correct the Tuesday accomplishment text.",
      submissionId: "report-one",
    });

    const review = decode(reviewTimeRecordSchema)({
      breakMinutes: "30",
      correction: {
        timeIn: "09:00",
        timeOut: "17:00",
      },
      decision: "correct",
      slug: "time-one",
      status: "approved",
    });

    expect(reopen).toMatchObject({ _tag: "Some" });
    expect(review).toMatchObject({
      _tag: "Some",
      value: {
        status: "approved",
      },
    });
  });
});
