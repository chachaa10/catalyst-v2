import { describe, expect, it } from "vite-plus/test";

import {
  queueFilterFields,
  queueKindLabel,
  queueReviewAction,
  queueStatusLabel,
} from "./queue-presentation.ts";

describe("verification queue presentation", () => {
  it("labels kinds and statuses", () => {
    expect(queueKindLabel("proposal")).toBe("Student external host proposal");
    expect(queueKindLabel("custom_kind")).toBe("Custom kind");
    expect(queueStatusLabel("revision")).toBe("Awaiting revision");
    expect(queueStatusLabel("custom_status")).toBe("Custom status");
  });

  it("derives review actions for claimed rows", () => {
    expect(
      queueReviewAction({ kind: "registration", myStatus: "reviewing" })
    ).toStrictEqual({
      label: "Review registration",
      path: "auditor/registration",
    });
    expect(
      queueReviewAction({ kind: "proposal", myStatus: "resubmitted" })
    ).toStrictEqual({
      label: "Review external host",
      path: "auditor/registration",
    });
    expect(
      queueReviewAction({ kind: "renewal", myStatus: "reviewing" })
    ).toStrictEqual({ label: "Review renewal", path: "auditor/evidence" });
    expect(
      queueReviewAction({ kind: "claim", myStatus: "reviewing" })
    ).toStrictEqual({ label: "Review request", path: "auditor/authority" });
    expect(
      queueReviewAction({ kind: "registration", myStatus: "submitted" })
    ).toBeNull();
  });

  it("builds filter fields with assigned auditor options", () => {
    const fields = queueFilterFields([{ id: "9", name: "Ana Auditor" }]);
    expect(fields.map((field) => field.name)).toStrictEqual([
      "kind",
      "status",
      "assigned",
    ]);
    expect(fields.at(-1)?.items).toStrictEqual([
      { label: "Ana Auditor", value: "9" },
    ]);
  });
});
