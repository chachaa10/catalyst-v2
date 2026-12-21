import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vite-plus/test";

import FieldError from "../../src/lib/components/ui/field/field-error.svelte";
import FieldLabel from "../../src/lib/components/ui/field/field-label.svelte";

describe("field markup", () => {
  it("renders a single error message in an alert", () => {
    render(FieldError, {
      props: { errors: [{ message: "Email is required" }] },
    });

    expect(screen.getByRole("alert").textContent).toBe("Email is required");
  });

  it("renders multiple error messages as list items in order", () => {
    render(FieldError, {
      props: {
        errors: [
          { message: "Email is required" },
          { message: "Email looks invalid" },
        ],
      },
    });

    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent)
    ).toStrictEqual(["Email is required", "Email looks invalid"]);
  });

  it("renders no alert when the only error has no message", () => {
    render(FieldError, {
      props: { errors: [{}] },
    });

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("associates a field label with its input", () => {
    const { container } = render(FieldLabel, { props: { for: "email" } });

    const input = document.createElement("input");
    input.id = "email";
    input.type = "email";
    container.append(input);

    const label = container.querySelector("label");

    expect(label?.control).toBe(input);
  });
});
