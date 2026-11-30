import { goto } from "$app/navigation";
import { toast } from "svelte-sonner";
import { beforeEach, expect, it, vi } from "vitest";

import { actionToast } from "../src/lib/feedback/action-toast";

vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("svelte-sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

const openRelatedRecord = async (): Promise<void> => {
  actionToast({
    link: { href: "/admin/terms/term-a", label: "View the term" },
    text: "Term saved.",
    tone: "success",
  });
  const [, options] = vi.mocked(toast.success).mock.calls[0] ?? [];
  const action = options?.action;
  if (!(action && typeof action === "object" && "onClick" in action)) {
    throw new Error("The toast did not offer the related record.");
  }
  // The callback uses no pointer data.
  await action.onClick(
    new Event("click") as Parameters<typeof action.onClick>[0]
  );
};

beforeEach(() => {
  vi.resetAllMocks();
});

it("opens a related record with app navigation", async () => {
  vi.mocked(goto).mockResolvedValue(undefined);

  await openRelatedRecord();

  expect(goto).toHaveBeenCalledWith("/admin/terms/term-a");
  expect(toast.error).not.toHaveBeenCalled();
});

it("shows feedback when the related destination cannot be opened", async () => {
  const rejection = Promise.reject(new Error("No matching route"));
  // Keep the failing-before run focused on the missing feedback.
  void rejection.catch(() => {});
  vi.mocked(goto).mockReturnValue(rejection);

  await openRelatedRecord();

  expect(toast.error).toHaveBeenCalledWith(
    "Not done",
    expect.objectContaining({ description: "Could not open the related page." })
  );
});
