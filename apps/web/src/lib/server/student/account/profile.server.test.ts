import { ProfileValidationError } from "@catalyst-v2/core/students";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock(import("@/lib/server/effect-result.server"), () => ({
  runServerEffect: async () => {
    await Promise.resolve();

    return {
      error: new Error("Unused in this test."),
      ok: false as const,
    };
  },
}));

const { actionFailure } =
  await import("#lib/server/student/account/profile.server.js");

describe("profile action failure", () => {
  it("humanizes field errors instead of exposing validation codes", () => {
    const result = actionFailure(
      new ProfileValidationError({
        fieldErrors: { phoneNumber: "phone_number_required_onboarding" },
        transient: false,
      }),
      "save-personal"
    );

    expect(result.failure.fieldErrors).toStrictEqual({
      phoneNumber: "Enter your phone number before finishing onboarding.",
    });
  });
});
