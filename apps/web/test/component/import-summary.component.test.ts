import { cleanup, screen } from "@testing-library/svelte";
import { SvelteComponent } from "svelte";
import type { ComponentInternals } from "svelte";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type PageHeaderComponent from "#lib/features/admin/components/admin-page-header.svelte";
import type { RosterCheckRow } from "#lib/features/users/roster-checks.ts";

import { renderAsync } from "./render-async.ts";

interface SnippetArg {
  props: { onclick: () => void };
}

type Snippet = (anchor: Node, arg?: () => SnippetArg) => void;

interface PageHeaderProps {
  children?: Snippet | undefined;
  description?: string | undefined;
  title?: string | undefined;
}

const TableStub = (anchor: Comment) => {
  const stub = document.createElement("div");
  stub.dataset["flexibleTableStub"] = "true";
  anchor.before(stub);
};

const dataTablePath = vi.hoisted(
  () => "#lib/components/shared/data-table.svelte" as const
);

const selectPath = vi.hoisted(
  () => "#lib/components/ui/select/index.js" as const
);

const selectStub = Object.assign(() => ({}), SvelteComponent);

vi.mock(import("$app/forms"), () => ({
  enhance: () => ({ destroy: () => {} }),
}));

vi.mock(import("@hugeicons/svelte"), () => ({
  HugeiconsIcon: () => ({}),
}));

const renderSnippet = (
  snippet: Snippet | undefined,
  anchor: Node,
  arg?: () => SnippetArg
) => {
  if (snippet) {
    snippet(anchor, arg);
  }
};

const pageHeaderStub: typeof PageHeaderComponent = Object.assign(
  (internals: ComponentInternals, props: PageHeaderProps) => {
    if (!(internals instanceof Node)) {
      throw new TypeError("PageHeader stub anchor is not a node.");
    }

    const heading = document.createElement("h1");
    heading.textContent = props.title ?? "";
    internals.parentNode?.insertBefore(heading, internals);

    if (props.description !== undefined && props.description !== "") {
      const paragraph = document.createElement("p");
      paragraph.textContent = props.description;
      internals.parentNode?.insertBefore(paragraph, internals);
    }

    renderSnippet(props.children, internals);

    return {};
  },
  SvelteComponent
);

vi.mock(
  import("#lib/features/admin/components/admin-page-header.svelte"),
  () => ({
    default: pageHeaderStub,
  })
);

vi.mock(import(dataTablePath), () => ({
  default: TableStub,
}));

vi.mock(import(selectPath), () => ({
  Root: selectStub,
  Trigger: selectStub,
  Value: selectStub,
  Content: selectStub,
  Item: selectStub,
}));

interface ActorInput {
  assignmentId: string;
  role: "admin";
  scopeId: string | null;
  scopeType: "global";
  userId: string;
}

interface PageDataInput {
  actor: ActorInput;
  deferred: Promise<{ terms: undefined }>;
  failedNotices: number;
  flash: null;
  term: null;
  unreadNotices: number;
  user: { email: string; name: string };
}

interface ImportFormInput {
  error: undefined;
  rows: RosterCheckRow[];
  saved: boolean;
}

const rows: RosterCheckRow[] = [
  { line: 2, studentId: "2024-0001", status: "created", errors: [] },
  { line: 3, studentId: "2024-0002", status: "updated", errors: [] },
];

const data: PageDataInput = {
  deferred: Promise.resolve({ terms: undefined }),
  actor: {
    assignmentId: "assignment-1",
    role: "admin",
    scopeId: null,
    scopeType: "global",
    userId: "user-1",
  },
  failedNotices: 0,
  flash: null,
  term: null,
  unreadNotices: 0,
  user: { email: "admin@example.com", name: "Admin" },
};

const { default: ImportPage } =
  await import("../../src/routes/(admin)/admin/students/import/+page.svelte");

describe("student import result summary", () => {
  afterEach(() => {
    cleanup();
  });

  it("announces the import result and keeps the counts visible", async () => {
    const form: ImportFormInput = { error: undefined, rows, saved: false };

    await renderAsync(ImportPage, {
      props: { data, form },
    });

    const summary = screen.getByRole("region", { name: "Import preview" });

    expect(summary.getAttribute("aria-live")).toBe("polite");
    expect(
      screen.getByRole("heading", { name: "Import preview" }).textContent
    ).toBe("Import preview");
    expect(
      screen.getByText(
        "2 rows read. 2 ready. 0 failed. 0 duplicate student IDs."
      ).textContent
    ).toBe("2 rows read. 2 ready. 0 failed. 0 duplicate student IDs.");
    expect(
      screen.getByText("Created 1 · Updated 1 · Failed 0 · Valid 2").textContent
    ).toBe("Created 1 · Updated 1 · Failed 0 · Valid 2");
  });

  it("names the failed line and reason when a row fails", async () => {
    const failedRows: RosterCheckRow[] = [
      { line: 2, studentId: "2024-0001", status: "created", errors: [] },
      {
        line: 3,
        studentId: "2024-0002",
        status: "failed",
        errors: ["Missing email"],
      },
    ];

    const form: ImportFormInput = {
      error: undefined,
      rows: failedRows,
      saved: false,
    };

    await renderAsync(ImportPage, {
      props: { data, form },
    });

    expect(
      screen.getByText(
        "2 rows read. 1 ready. 1 failed. 0 duplicate student IDs."
      ).textContent
    ).toBe("2 rows read. 1 ready. 1 failed. 0 duplicate student IDs.");
    expect(
      screen.getByText("Created 1 · Updated 0 · Failed 1 · Valid 1").textContent
    ).toBe("Created 1 · Updated 0 · Failed 1 · Valid 1");
    expect(
      screen.getByText("Line 3 · 2024-0002: Missing email").textContent
    ).toBe("Line 3 · 2024-0002: Missing email");
  });

  it("headings the saved result as saved, not preview", async () => {
    const form: ImportFormInput = { error: undefined, rows, saved: true };

    await renderAsync(ImportPage, {
      props: { data, form },
    });

    expect(
      screen.getByRole("heading", { name: "Import saved" }).textContent
    ).toBe("Import saved");
    expect(
      screen.queryByRole("heading", { name: "Import preview" })
    ).toBeNull();
  });
});
