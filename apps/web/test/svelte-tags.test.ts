import { describe, expect, it } from "vitest";

import {
  checkSource,
  compareIssues,
  groupByFile,
  splitByBaseline,
} from "../scripts/svelte-tags";

const file = "apps/web/src/routes/probe/+page.svelte";

const tags = (source: string) =>
  checkSource(source, file)
    .toSorted(compareIssues)
    .map((issue) => issue.rule);

describe("the native element rule", () => {
  it("reports a native element that has a component", () => {
    expect(tags("<button>Save</button>")).toStrictEqual(["button"]);
  });

  it("reports the component that replaces the element", () => {
    const [issue] = checkSource("<button>Save</button>", file);

    expect(issue?.message).toBe(
      "Use Button from $lib/components/ui/button instead of <button>."
    );
    expect(issue?.line).toBe(1);
    expect(issue?.column).toBe(1);
  });

  it("keeps the text and layout elements", () => {
    expect(tags("<div><p>Note</p><span>1</span></div>")).toStrictEqual([]);
  });

  it("reports a form control", () => {
    expect(tags('<input name="email" /><textarea></textarea>')).toStrictEqual([
      "input",
      "textarea",
    ]);
  });

  it("reports a checkbox input as a Checkbox", () => {
    expect(
      checkSource('<input type="checkbox" />', file)[0]?.message
    ).toContain("Checkbox");
  });

  it("keeps a hidden input", () => {
    expect(tags('<input type="hidden" name="id" value="1" />')).toStrictEqual(
      []
    );
  });

  it("names the Select component for a select element", () => {
    const [issue] = checkSource(
      '<select bind:value={value}><option value="a">A</option></select>',
      file
    );

    expect(issue?.message).toBe(
      "Use Select.Root from $lib/components/ui/select instead of <select>."
    );
  });

  it("names the Select item for an option element", () => {
    const issues = checkSource('<option value="a">A</option>', file);

    expect(issues[0]?.message).toContain("Select.Item");
  });

  it("reports a table part", () => {
    expect(
      tags("<table><tbody><tr><td>x</td></tr></tbody></table>")
    ).toStrictEqual(["table", "tbody", "tr", "td"]);
  });

  it("reports svelte:element", () => {
    expect(tags("<svelte:element this={tag} />")).toStrictEqual([
      "svelte:element",
    ]);
  });

  it("reports a static svelte:element tag", () => {
    expect(tags('<svelte:element this="button" />')).toStrictEqual(["button"]);
  });

  it("keeps an element with a reason above it", () => {
    const source = [
      "<!-- ste-svelte-tag-ok: the dialog needs native focus order -->",
      "<button>Close</button>",
    ].join("\n");

    expect(tags(source)).toStrictEqual([]);
  });

  it("reports an element when the marker holds no reason", () => {
    const source = [
      "<!-- ste-svelte-tag-ok: -->",
      "<button>Close</button>",
    ].join("\n");

    expect(tags(source)).toStrictEqual(["button"]);
  });

  it("reports a broken file once", () => {
    expect(tags("<div>{#if}</div>")).toStrictEqual(["svelte-parse-error"]);
  });
});

describe("the baseline ratchet", () => {
  const issues = checkSource("<button>a</button><button>b</button>", file);

  it("groups the sites by file and rule", () => {
    expect(groupByFile(issues)).toStrictEqual({ [file]: ["button", "button"] });
  });

  it("keeps the known sites and reports nothing new", () => {
    const { known, newIssues, stale } = splitByBaseline(issues, {
      [file]: ["button", "button"],
    });

    expect({ known, stale }).toStrictEqual({ known: 2, stale: 0 });
    expect(newIssues).toStrictEqual([]);
  });

  it("reports the sites above the baseline", () => {
    const { newIssues } = splitByBaseline(issues, { [file]: ["button"] });

    expect(newIssues).toHaveLength(1);
  });

  it("reports the entries that a migration removed", () => {
    const { known, stale } = splitByBaseline(issues, {
      [file]: ["button", "button", "label"],
    });

    expect({ known, stale }).toStrictEqual({ known: 2, stale: 1 });
  });
});
