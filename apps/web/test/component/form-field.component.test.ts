import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vite-plus/test";

import FormFieldHarness from "./mocks/form-field-harness.svelte";

describe("FormField", () => {
  it("wires the label, optional suffix, hint, error and ARIA attributes", () => {
    render(FormFieldHarness, {
      props: {
        label: "Display name",
        optional: true,
        hint: "Shown to companies.",
        error: "Enter a display name.",
      },
    });

    const input = screen.getByLabelText("Display name (optional)");
    const hint = screen.getByText("Shown to companies.");
    const error = screen.getByRole("alert");

    expect(input.id.length).toBeGreaterThan(0);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(error.textContent).toBe("Enter a display name.");
    expect(input.getAttribute("aria-describedby")).toBe(
      `${hint.id} ${error.id}`
    );
  });

  it("omits error, hint and aria-invalid when the field is valid", () => {
    render(FormFieldHarness, {
      props: { label: "Display name" },
    });

    const input = screen.getByLabelText("Display name");

    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(input.getAttribute("aria-describedby")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
