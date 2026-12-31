import { render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vite-plus/test";

import FilterBar from "../../src/lib/components/shared/filter-bar.svelte";

vi.mock(import("@hugeicons/svelte"), () => ({
  HugeiconsIcon: () => ({}),
}));

describe("FilterBar search label", () => {
  it("marks the default search label as optional", () => {
    render(FilterBar, { props: { search: "" } });

    const searchbox = screen.getByRole("searchbox");
    expect(searchbox.getAttribute("aria-label")).toBe("Search (optional)");
    expect(searchbox.getAttribute("placeholder")).toBe("Search (optional)");
  });

  it("uses a custom search label exactly as given", () => {
    render(FilterBar, {
      props: { search: "", searchLabel: "Find people (optional)" },
    });

    const searchbox = screen.getByRole("searchbox");
    expect(searchbox.getAttribute("aria-label")).toBe("Find people (optional)");
    expect(searchbox.getAttribute("placeholder")).toBe(
      "Find people (optional)"
    );
  });

  it("shows Clear only when a filter is active", async () => {
    const view = render(FilterBar, { props: { search: "" } });

    expect(screen.queryByRole("link", { name: "Clear filters" })).toBeNull();

    await view.rerender({ search: "ada" });

    const clear = screen.getByRole("link", { name: "Clear filters" });
    expect(clear.getAttribute("href")).toBe("/admin");
    expect(clear.textContent).toBe(" Clear");
  });
});
