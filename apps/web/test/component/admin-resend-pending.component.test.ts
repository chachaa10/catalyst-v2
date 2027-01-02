import type { SubmitFunction } from "$app/forms";
import type { NotificationRow } from "@catalyst-v2/core/notifications";
import type {
  AdminHomeCard,
  AdminQueueCounts,
  AdminTerm,
} from "@catalyst-v2/core/reporting";
import { screen } from "@testing-library/svelte";
import { SvelteComponent, tick } from "svelte";
import type { ComponentInternals } from "svelte";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type PageHeaderComponent from "#lib/features/admin/components/admin-page-header.svelte";
import type {
  AdminSetupFacts,
  AdminTermFact,
} from "#lib/features/admin/home.ts";

import { renderAsync } from "./render-async.ts";

interface ReadFailure {
  message: string;
  ok: false;
}

interface ReadSuccess<T> {
  ok: true;
  value: T;
}

interface AdminHomeFixture {
  cards: AdminHomeCard[];
  work: null;
  cohort: null;
  counts: AdminQueueCounts;
  failedNotices: NotificationRow[];
  term: AdminTerm | null;
  unreadNotices: number;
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

interface AdminPageDataFixture extends AdminLayoutData {
  deferred: Promise<{
    home: ReadFailure | ReadSuccess<AdminHomeFixture>;
    setupFacts: ReadFailure | ReadSuccess<AdminSetupFacts>;
    term: AdminTermFact | null;
  }>;
}

type FailedNoticeRow = NotificationRow;

type SubmitAction = (input: { update: () => Promise<void> }) => Promise<void>;

type Submit = () => SubmitAction;

interface CapturedForm {
  node: HTMLFormElement;
  submit: Submit | undefined;
}

interface Harness {
  forms: CapturedForm[];
}

interface SnippetArg {
  props: { onclick: () => void };
}

type Snippet = (anchor: Node, arg?: () => SnippetArg) => void;

interface PageHeaderProps {
  children?: Snippet | undefined;
  description?: string | undefined;
  title?: string | undefined;
}

const harness = vi.hoisted<Harness>(() => ({ forms: [] }));

const renderSnippet = (
  snippet: Snippet | undefined,
  anchor: Node,
  arg?: () => SnippetArg
) => {
  if (snippet) {
    snippet(anchor, arg);
  }
};

vi.mock(import("$app/forms"), () => ({
  enhance: <
    Success extends Record<string, unknown> | undefined,
    Failure extends Record<string, unknown> | undefined,
  >(
    ...args: [HTMLFormElement, SubmitFunction<Success, Failure> | undefined]
  ) => {
    const [node, submitHandler] = args;

    const wrappedSubmit: Submit | undefined = submitHandler
      ? () =>
          async ({ update }) => {
            const action = new URL(node.action, "http://localhost/");
            const formData = new FormData(node);

            const submitted = await submitHandler({
              action,
              cancel: () => {},
              controller: new AbortController(),
              formData,
              formElement: node,
              submitter: null,
            });

            await submitted?.({
              action,
              formData,
              formElement: node,
              result: { location: "/", status: 200, type: "success" },
              update,
            });
          }
      : undefined;

    harness.forms.push({ node, submit: wrappedSubmit });

    return { destroy: () => {} };
  },
}));

vi.mock(import("@hugeicons/svelte"), () => ({
  HugeiconsIcon: () => ({}),
}));

const dataTablePath = vi.hoisted(
  () => "#lib/components/shared/data-table.svelte" as const
);

vi.mock(import(dataTablePath), () => ({
  default: TableStub,
}));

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

type CellSnippet = (
  anchor: Comment,
  row: () => FailedNoticeRow,
  columnId: () => string
) => void;

interface TableStubProps {
  rows: readonly FailedNoticeRow[];
  cell: CellSnippet;
}

const TableStub = (anchor: Comment, props: TableStubProps) => {
  for (const row of props.rows) {
    props.cell(
      anchor,
      () => row,
      () => "action"
    );
  }
};

const { default: AdminPage } =
  await import("../../src/routes/(admin)/admin/+page.svelte");

const notice = (id: string) => {
  const row: FailedNoticeRow = {
    id,
    subject: `Notice ${id}`,
    recipientEmail: "student@example.com",
    attempts: 2,
    error: "SMTP timeout",
    createdAt: "2026-12-01T10:00:00.000Z",
    body: "Notice body",
    readAt: null,
    relatedId: null,
    relatedType: null,
    sentAt: null,
    status: "failed",
    template: "notice",
    userId: "user-1",
  };

  return row;
};

const data: AdminPageDataFixture = {
  actor: {
    assignmentId: "assignment-1",
    role: "admin",
    scopeId: null,
    scopeType: "global",
    userId: "user-1",
  },
  failedNotices: 2,
  flash: null,
  term: null,
  unreadNotices: 2,
  user: { email: "admin@example.com", name: "Admin" },
  deferred: Promise.resolve({
    setupFacts: { ok: false, message: "The setup status did not load." },
    term: null,
    home: {
      ok: true,
      value: {
        cards: [],
        work: null,
        cohort: null,
        counts: {
          failedNotices: 2,
          openOverrides: 0,
          pendingCompanies: 0,
          placementsNearEnd: 0,
          verificationCases: 0,
        },
        term: null,
        unreadNotices: 2,
        failedNotices: [notice("notice-1"), notice("notice-2")],
      },
    },
  }),
};

const resendEntry = (id: string) =>
  harness.forms.find(
    (entry) =>
      entry.node.getAttribute("action") === "?/resend" &&
      entry.node.querySelector('input[name="id"]')?.getAttribute("value") === id
  );

const buttonAt = (buttons: readonly HTMLButtonElement[], index: number) => {
  const button = buttons[index];

  if (button === undefined) {
    throw new Error(`Expected a button at index ${index}.`);
  }

  return button;
};

const buttonState = (button: HTMLButtonElement) =>
  [
    button.disabled,
    button.getAttribute("aria-busy"),
    button.textContent?.trim(),
  ] as const;

describe("admin failed notice resend pending feedback", () => {
  let buttons: HTMLButtonElement[] = [];
  let entry: CapturedForm | undefined;
  let submit: Submit | undefined;

  const startPendingSuccess = () => {
    if (submit === undefined) {
      throw new Error("Expected the resend form submit function.");
    }

    const deferred = Promise.withResolvers<boolean>();

    const pending = submit()({
      update: async () => {
        await deferred.promise;
      },
    });

    return {
      pending,
      resolveUpdate: () => {
        deferred.resolve(true);
      },
    };
  };

  const startPendingFailure = () => {
    if (submit === undefined) {
      throw new Error("Expected the resend form submit function.");
    }

    const failure = new Error("resend failed");

    const pending = submit()({
      update: async () => {
        await Promise.resolve();
        throw failure;
      },
    });

    return { failure, pending };
  };

  beforeEach(async () => {
    harness.forms.length = 0;
    await renderAsync(AdminPage, { props: { data, form: null } });
    buttons = screen
      .getAllByRole("button", {
        name: "Resend",
      })
      .filter(
        (button): button is HTMLButtonElement =>
          button instanceof HTMLButtonElement
      );
    entry = resendEntry("notice-1");
    submit = entry?.submit;
  });

  it("renders an enabled Resend button for each failed notice", () => {
    expect(buttons).toHaveLength(2);

    for (const button of buttons) {
      expect(buttonState(button)).toStrictEqual([false, "false", "Resend"]);
    }
  });

  it("marks only the submitting row busy while the update is pending", async () => {
    startPendingSuccess();
    await tick();

    expect(buttonState(buttonAt(buttons, 0))).toStrictEqual([
      true,
      "true",
      "Resending\u2026",
    ]);
    expect(buttonState(buttonAt(buttons, 1))).toStrictEqual([
      false,
      "false",
      "Resend",
    ]);
  });

  it("clears the busy state after a successful update", async () => {
    const { pending, resolveUpdate } = startPendingSuccess();

    resolveUpdate();
    await pending;
    await tick();

    expect(buttonState(buttonAt(buttons, 0))).toStrictEqual([
      false,
      "false",
      "Resend",
    ]);
    expect(buttonState(buttonAt(buttons, 1))).toStrictEqual([
      false,
      "false",
      "Resend",
    ]);
  });

  it("clears the busy state after a failing update", async () => {
    const { failure, pending } = startPendingFailure();

    const watch = async () => {
      try {
        await pending;

        return null;
      } catch (error) {
        return error;
      }
    };

    const settled = watch();

    await tick();
    await expect(settled).resolves.toBe(failure);
    await tick();

    expect(buttonState(buttonAt(buttons, 0))).toStrictEqual([
      false,
      "false",
      "Resend",
    ]);
    expect(buttonState(buttonAt(buttons, 1))).toStrictEqual([
      false,
      "false",
      "Resend",
    ]);
  });
});
