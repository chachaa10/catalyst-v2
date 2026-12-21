import { describe, expect, it } from "vite-plus/test";

import { actionToastMessage } from "@/lib/feedback/action-toast-message";

describe("the related record action in a toast", () => {
  it("offers the related record with app navigation", () => {
    const message = actionToastMessage({
      link: { href: "/admin/terms/term-a", label: "View the term" },
      text: "Term saved.",
      tone: "success",
    });

    expect(message).toStrictEqual({
      description: "Term saved.",
      duration: 5000,
      link: { href: "/admin/terms/term-a", label: "View the term" },
      title: "Done",
      tone: "success",
    });
  });

  it("reports a failure tone with the action result", () => {
    const message = actionToastMessage({
      text: "The term was not saved.",
      tone: "error",
    });

    expect(message).toStrictEqual({
      description: "The term was not saved.",
      duration: Number.POSITIVE_INFINITY,
      link: undefined,
      title: "Not done",
      tone: "error",
    });
  });
});
