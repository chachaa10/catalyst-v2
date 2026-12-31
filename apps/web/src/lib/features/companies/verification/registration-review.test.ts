import { describe, expect, it } from "vite-plus/test";

import {
  categoryOptions,
  decisionOptions,
  duplicateReasonLabel,
  historyActionLabel,
  isRegistrationCorrecting,
  isRegistrationWaiting,
  previewItemFor,
  registrationPreviewHref,
  registrationStatusLabel,
  verificationStatusLabel,
} from "./registration-review.ts";

describe("registration review presentation", () => {
  it("labels review status and history values", () => {
    expect(verificationStatusLabel("revision")).toBe("Awaiting revision");
    expect(verificationStatusLabel("approved")).toBe("Approved");
    expect(verificationStatusLabel("custom_state")).toBe("Custom state");
    expect(historyActionLabel("revision")).toBe("Returned for correction");
    expect(duplicateReasonLabel("email_domain")).toBe(
      "Same business email domain"
    );
  });

  it("labels representative registration statuses", () => {
    expect(registrationStatusLabel("revision")).toBe("Needs revision");
    expect(registrationStatusLabel("submitted")).toBe("Submitted");
    expect(registrationStatusLabel("custom_state")).toBe("Custom state");
  });

  it("derives decision options", () => {
    expect(decisionOptions(true).map((item) => item.label)).toStrictEqual([
      "Verify host",
      "Return for correction",
      "Reject host",
    ]);
    expect(decisionOptions(false).map((item) => item.label)).toStrictEqual([
      "Approve company and authority",
      "Return whole package",
      "Reject registration",
    ]);
  });

  it("filters rejection categories by proposal", () => {
    expect(
      categoryOptions(["Other", "Invalid authority"], true).map(
        (item) => item.value
      )
    ).toStrictEqual(["Other"]);
    expect(
      categoryOptions(["Other", "Invalid authority"], false).map(
        (item) => item.value
      )
    ).toStrictEqual(["Other", "Invalid authority"]);
  });

  it("routes preview items and preview links", () => {
    expect(previewItemFor("fullName")).toBe("authority");
    expect(previewItemFor("jobTitle")).toBe("authority");
    expect(previewItemFor("companyName")).toBe("business");
    expect(registrationPreviewHref("/preview", "REG-1", 2, "authority")).toBe(
      "/preview?reference=REG-1&revision=2&item=authority"
    );
  });

  it("derives registration awaiting predicates", () => {
    expect(isRegistrationCorrecting("revision")).toBeTruthy();
    expect(isRegistrationCorrecting("submitted")).toBeFalsy();
    expect(isRegistrationWaiting("reviewing")).toBeTruthy();
    expect(isRegistrationWaiting("revision")).toBeFalsy();
  });
});
