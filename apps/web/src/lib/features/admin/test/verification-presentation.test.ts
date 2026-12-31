import { describe, expect, it } from "vite-plus/test";

import { reviewStatusLabel } from "@/lib/features/admin/verification-presentation";

describe("verification assignment presentation", () => {
  it("labels review statuses and falls back to the shared formatter", () => {
    expect(reviewStatusLabel("reviewing")).toBe("Under review");
    expect(reviewStatusLabel("submitted")).toBe("Submitted");
    expect(reviewStatusLabel("resubmitted")).toBe("Resubmitted");
    expect(reviewStatusLabel("revision")).toBe("Awaiting revision");
    expect(reviewStatusLabel("pending_verification")).toBe(
      "Pending verification"
    );
  });
});
