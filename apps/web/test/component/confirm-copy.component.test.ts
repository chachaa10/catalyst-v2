import { cleanup, fireEvent, screen } from "@testing-library/svelte";
import { SvelteComponent } from "svelte";
import type { ComponentInternals } from "svelte";
import type { LegacyComponentType } from "svelte/legacy";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type PageHeaderComponent from "#lib/features/admin/components/admin-page-header.svelte";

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

interface DialogProps {
  child?: Snippet;
  children?: Snippet;
}

interface AdminLayoutData {
  actor: {
    assignmentId: string;
    role: "admin";
    scopeId: null;
    scopeType: "global";
    userId: string;
  };
  failedNotices: number;
  flash: null;
  term: { name: string; state: string } | null;
  unreadNotices: number;
  user: { email: string; name: string };
}

type TermsData = Awaited<
  ReturnType<
    typeof import("../../src/routes/(admin)/admin/terms/[id]/+page.server.ts").load
  >
> &
  AdminLayoutData;

vi.mock(import("$app/forms"), () => ({
  enhance: () => ({ destroy: () => {} }),
}));

vi.mock(import("@hugeicons/svelte"), () => ({ HugeiconsIcon: () => ({}) }));

const renderSnippet = (
  snippet: Snippet | undefined,
  anchor: Node,
  arg?: () => SnippetArg
) => {
  if (snippet) {
    snippet(anchor, arg);
  }
};

const childArg = () => ({ props: { onclick: () => {} } });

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

const dialogModuleSpecifier = vi.hoisted(
  () => "#lib/components/ui/alert-dialog/index.js" as const
);

vi.mock(import(dialogModuleSpecifier), () => ({
  Root: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Trigger: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.child, anchor, childArg);
  },
  Content: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Header: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Cancel: (anchor: Comment, props: DialogProps) => {
    renderSnippet(props.children, anchor);
  },
  Title: (anchor: Comment, props: DialogProps) => {
    const heading = document.createElement("h2");
    const innerAnchor = document.createComment("");
    heading.append(innerAnchor);
    anchor.before(heading);
    renderSnippet(props.children, innerAnchor);
  },
  Description: (anchor: Comment, props: DialogProps) => {
    const paragraph = document.createElement("p");
    const innerAnchor = document.createComment("");
    paragraph.append(innerAnchor);
    anchor.before(paragraph);
    renderSnippet(props.children, innerAnchor);
  },
}));

const mockStubComponent: LegacyComponentType = Object.assign(
  () => ({}),
  SvelteComponent
);

const selectPath = vi.hoisted(
  () => "#lib/components/ui/select/index.js" as const
);

vi.mock(import(selectPath), () => ({
  Root: mockStubComponent,
  Trigger: mockStubComponent,
  Value: mockStubComponent,
  Content: mockStubComponent,
  Item: mockStubComponent,
}));

const { default: TermsPage } =
  await import("../../src/routes/(admin)/admin/terms/[id]/+page.svelte");

const adminLayoutData: AdminLayoutData = {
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

const termsData: (archived: boolean) => TermsData = (archived) => ({
  ...adminLayoutData,
  term: null,
  deferred: Promise.resolve({
    term: {
      ok: true,
      value: {
        id: "term-1",
        name: "2026 A.Y. First Semester",
        code: "2026-2027-1",
        state: "active",
        startsDate: "2026-06-01",
        endsDate: "2026-10-31",
        startsAt: "2026-06-01",
        endsAt: "2026-10-31",
        semester: "first",
        archived,
        sectionCount: 3,
        courseCount: 5,
        studentCount: 120,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
    },
    termRanges: [],
  }),
});

const clickTrigger = async (name: string) => {
  const trigger = screen
    .getAllByRole("button", { name })
    .find((button) => button.getAttribute("type") === "button");

  if (!trigger) {
    throw new TypeError(`trigger button not found: ${name}`);
  }

  await fireEvent.click(trigger);
};

describe("confirm dialog copy", () => {
  afterEach(() => {
    cleanup();
  });

  it("names the effect when a term returns to active lists", async () => {
    await renderAsync(TermsPage, {
      props: { data: termsData(true), form: null },
    });

    await clickTrigger("Restore term");

    expect(
      screen.getByRole("heading", { name: "Restore this term?" }).textContent
    ).toBe("Restore this term?");
    expect(
      screen.getByText("The term returns to active lists.").textContent
    ).toBe("The term returns to active lists.");
  });

  it("names the effect and reversal when a term leaves active lists", async () => {
    await renderAsync(TermsPage, {
      props: { data: termsData(false), form: null },
    });

    await clickTrigger("Archive term");

    expect(
      screen.getByRole("heading", { name: "Archive this term?" }).textContent
    ).toBe("Archive this term?");
    expect(
      screen.getByText(
        "The term leaves active lists. You can restore it later."
      ).textContent
    ).toBe("The term leaves active lists. You can restore it later.");
  });
});
