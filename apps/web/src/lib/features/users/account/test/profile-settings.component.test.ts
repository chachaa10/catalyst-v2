import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock(import("$app/forms"), () => ({
  enhance: () => ({ destroy: () => {} }),
}));

vi.mock(import("@hugeicons/svelte"), () => ({
  HugeiconsIcon: () => ({}),
}));

const { default: ProfileSettings } =
  await import("@/lib/features/users/account/profile-settings.svelte");

describe("profile settings", () => {
  afterEach(cleanup);

  it("shows the account navigation, read-only fields and saved name diff", () => {
    const { container } = render(ProfileSettings, {
      props: {
        account: {
          email: "rep@example.test",
          name: "New Name",
          role: "company_representative",
        },
        form: {
          saved: {
            changes: [
              {
                after: "New Name",
                before: "Old Name",
                label: "Display name",
              },
            ],
            text: "Display name changed from Old Name to New Name.",
            title: "Profile updated",
          },
        },
        profileHref: "/company-representative/profile",
        securityHref: "/company-representative/security",
      },
    });

    expect({
      profile: screen
        .getByRole("link", { name: "Profile" })
        .getAttribute("href"),
      security: screen
        .getByRole("link", { name: "Account security" })
        .getAttribute("href"),
    }).toStrictEqual({
      profile: "/company-representative/profile",
      security: "/company-representative/security",
    });
    expect({
      diff: container.textContent?.includes(
        "Display name: Old Name → New Name"
      ),
      email: container.textContent?.includes("rep@example.test"),
      role: container.textContent?.includes("Company Representative"),
    }).toStrictEqual({ diff: true, email: true, role: true });
    expect(container.querySelector('[role="status"]')).not.toBeNull();
    expect(
      container.querySelectorAll('input[name="email"], input[name="role"]')
    ).toHaveLength(0);
  });

  it("renders a plain field error and no saved confirmation", () => {
    const { container } = render(ProfileSettings, {
      props: {
        account: {
          email: "student@example.test",
          name: "Student Name",
          role: "student",
        },
        form: {
          error: "Enter a display name with at least 2 characters.",
          fieldErrors: {
            name: "Enter a display name with at least 2 characters.",
          },
        },
        profileHref: "/student/profile",
        securityHref: "/student/security",
      },
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "Enter a display name with at least 2 characters."
    );
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(
      container.querySelector('[data-slot="field-error"]')?.textContent
    ).toContain("Enter a display name with at least 2 characters.");
  });
});
