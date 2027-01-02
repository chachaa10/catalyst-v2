import { renderAsync } from "@test/component/render-async.ts";
import { cleanup, screen } from "@testing-library/svelte";
import { createRequestLogger } from "evlog";
import { SvelteComponent } from "svelte";
import type { LegacyComponentType } from "svelte/legacy";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { diagnose } from "#lib/server/error-message.server.ts";
import { testTracing } from "#lib/server/test/tracing.ts";

interface BulkFailure {
  data: { error?: string; fieldErrors?: Record<string, string> };
  status: number;
}

const longReason = "x".repeat(501);

const harness = vi.hoisted(() => ({
  bulkReassign: vi.fn<
    () => Promise<{
      changed: boolean;
      ok: true;
      value: { failed: never[]; succeeded: string[]; updated: number };
    }>
  >(async () => {
    await Promise.resolve();

    return {
      changed: true,
      ok: true,
      value: { failed: [], succeeded: [], updated: 1 },
    };
  }),
}));

vi.doMock(import("#lib/server/admin.server.ts"), () => ({
  appErrorMessage: (cause: unknown) => diagnose(cause).message,
  appErrorStatus: (cause: unknown) => diagnose(cause).status ?? 500,
  requireAdmin: async () => {
    await Promise.resolve();

    return {
      actor: {
        assignmentId: "assignment-1",
        role: "admin",
        scopeId: null,
        scopeType: "global",
        userId: "actor-1",
      },
      user: {
        createdAt: new Date(0),
        email: "admin@example.com",
        emailVerified: true,
        id: "actor-1",
        mustChangePassword: false,
        name: "Admin",
        phoneNumber: "",
        postalCode: "",
        status: "active",
        twoFactorEnabled: false,
        updatedAt: new Date(0),
      },
    };
  },
}));

vi.doMock(import("#lib/server/ojt/admin-extract.server.ts"), () => ({
  bulkReassignSectionCourseAdvisers: harness.bulkReassign,
}));

vi.doMock(import("#lib/server/flash.server.ts"), () => ({
  setFlash: () => {},
}));

const { actions } =
  await import("@/routes/(admin)/admin/section-courses/+page.server.ts");

const mockStubComponent: LegacyComponentType = Object.assign(
  () => ({}),
  SvelteComponent
);

vi.mock(import("$app/forms"), () => ({
  enhance: () => ({ destroy() {} }),
}));

vi.mock(import("@hugeicons/svelte"), () => ({
  HugeiconsIcon: () => ({}),
}));

vi.mock(
  import("#lib/features/admin/components/admin-page-header.svelte"),
  () => ({
    default: mockStubComponent,
  })
);

vi.mock(import("#lib/components/shared/filter-bar.svelte"), () => ({
  default: mockStubComponent,
}));

vi.mock(import("#lib/components/shared/pager.svelte"), () => ({
  default: mockStubComponent,
}));

vi.mock(import("#lib/components/shared/status-badge.svelte"), () => ({
  default: mockStubComponent,
}));

const dataTablePath = vi.hoisted(
  () => "#lib/components/shared/data-table.svelte" as const
);

vi.mock(import(dataTablePath), () => ({
  default: mockStubComponent,
}));

vi.mock(import("#lib/components/ui/select/index.js"), () => ({
  Root: mockStubComponent,
  Trigger: mockStubComponent,
  Value: mockStubComponent,
  Content: mockStubComponent,
  Item: mockStubComponent,
}));

const { default: Page } =
  await import("@/routes/(admin)/admin/section-courses/+page.svelte");

type BulkActionEvent = Parameters<typeof actions.bulkReassign>[0];

const isBulkFailure = (value: unknown): value is BulkFailure =>
  typeof value === "object" &&
  value !== null &&
  "status" in value &&
  "data" in value;

const callBulkReassign = async (event: BulkActionEvent) => {
  const result: unknown = await actions.bulkReassign(event);

  if (!isBulkFailure(result)) {
    throw new Error("Unexpected bulk reassign result.");
  }

  return result;
};

const submit = async (entries: readonly (readonly [string, string])[]) => {
  const formData = new FormData();

  for (const [key, value] of entries) {
    formData.append(key, value);
  }

  const event: BulkActionEvent = {
    cookies: {
      delete() {},
      get: () => "",
      getAll: () => [],
      parse: () => ({ name: "", value: "" }),
      set() {},
      serialize: () => "",
    },
    fetch: globalThis.fetch,
    getClientAddress: () => "127.0.0.1",
    isDataRequest: false,
    isRemoteRequest: false,
    isSubRequest: false,
    locals: {
      log: createRequestLogger(),
      session: null,
    },
    params: {},
    platform: undefined,
    request: new Request(
      "http://localhost/admin/section-courses?/bulkReassign",
      {
        body: formData,
        method: "POST",
      }
    ),
    route: { id: "/(admin)/admin/section-courses" },
    setHeaders() {},
    tracing: testTracing,
    url: new URL("http://localhost/admin/section-courses"),
  };

  const result = await callBulkReassign(event);

  return result;
};

const sectionCourse = {
  adviserId: "adviser-1",
  adviserName: "Ada Lovelace",
  archived: false,
  courseCode: "CS 101",
  courseName: "Introduction to Computing",
  id: "section-1",
  programCode: "BS CS",
  sectionCode: "A",
  sectionId: "section-1",
  studentCount: 1,
  termCode: "2026-1",
};

await submit([["adviserId", ""]]);

const renderPage = async (form: BulkFailure["data"]) => {
  const sectionCourses = {
    ok: true,
    value: [sectionCourse],
  } satisfies { ok: true; value: (typeof sectionCourse)[] };

  return await renderAsync(Page, {
    props: {
      data: {
        actor: {
          assignmentId: "assignment-1",
          role: "admin",
          scopeId: null,
          scopeType: "global",
          userId: "actor-1",
        },
        deferred: Promise.resolve({
          adviserOptions: [
            { label: "Ada (ada@example.com)", value: "adviser-1" },
          ],
          page: {
            page: 1,
            pageCount: 1,
            rows: [sectionCourse],
            size: 20,
            total: 1,
          },
          sectionCourses,
        }),
        failedNotices: 0,
        flash: null,
        search: "",
        term: null,
        unreadNotices: 0,
        user: { email: "admin@example.com", name: "Admin" },
      },
      form,
    },
  });
};

interface ExpectedBulkErrors {
  absentFieldMessages: readonly string[];
  alert: string;
  fieldMessagesInDomOrder: readonly string[];
  idsMessage?: string;
  adviserMessage?: string;
  reasonMessage?: string;
}

const fieldErrorWithText = (message: string) => {
  const element = [
    ...document.querySelectorAll('[data-slot="field-error"]'),
  ].find((candidate) => candidate.textContent?.trim() === message);

  if (element === undefined) {
    throw new Error(`Missing field error: ${message}`);
  }

  return element;
};

const assertRenderedBulkErrors = (expected: ExpectedBulkErrors) => {
  const alertTexts = screen
    .getAllByRole("alert")
    .map((element) => element.textContent?.replaceAll(/\s+/gu, " ").trim());

  expect(alertTexts).toStrictEqual([
    expected.alert,
    ...expected.fieldMessagesInDomOrder,
  ]);

  for (const absent of expected.absentFieldMessages) {
    expect(screen.queryByText(absent)).toBeNull();
  }

  const region = screen.getByRole("region", {
    name: "Reassign selected",
  });

  if (expected.idsMessage !== undefined) {
    const idsError = fieldErrorWithText(expected.idsMessage);

    expect(region.contains(idsError)).toBeFalsy();
    expect(idsError.compareDocumentPosition(region)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  }

  if (expected.adviserMessage !== undefined) {
    expect(
      region.contains(fieldErrorWithText(expected.adviserMessage))
    ).toBeTruthy();
  }

  if (expected.reasonMessage !== undefined) {
    const reasonError = fieldErrorWithText(expected.reasonMessage);
    const reasonInput = screen.getByLabelText("Reason (optional)");

    expect(region.contains(reasonError)).toBeTruthy();
    expect(
      reasonError.closest('[data-slot="field"]')?.contains(reasonInput) ?? false
    ).toBeTruthy();
  }
};

describe("section-courses bulk field errors", () => {
  beforeEach(() => {
    harness.bulkReassign.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders all three invalid field messages in one pass", async () => {
    const failure = await submit([
      ["adviserId", ""],
      ["reason", longReason],
    ]);

    expect(failure.status).toBe(400);
    expect(failure.data.fieldErrors).toStrictEqual({
      adviserId: "Choose an adviser.",
      ids: "Choose at least one section course.",
      reason: "Keep the reason shorter.",
    });
    expect(failure.data.error).toBe(
      "Choose an adviser. Choose at least one section course. Keep the reason shorter."
    );
    expect(failure.data.error).not.toMatch(/Expected|P\d{4}|at \[|Mapping/u);

    await renderPage(failure.data);
    assertRenderedBulkErrors({
      absentFieldMessages: [],
      adviserMessage: "Choose an adviser.",
      alert:
        "Choose an adviser. Choose at least one section course. Keep the reason shorter.",
      fieldMessagesInDomOrder: [
        "Choose at least one section course.",
        "Choose an adviser.",
        "Keep the reason shorter.",
      ],
      idsMessage: "Choose at least one section course.",
      reasonMessage: "Keep the reason shorter.",
    });
    expect(harness.bulkReassign).not.toHaveBeenCalled();
  });

  it("renders only an empty adviser error with an otherwise valid payload", async () => {
    const failure = await submit([
      ["adviserId", ""],
      ["reason", "Because"],
      ["sectionCourseId", "section-1"],
    ]);

    expect(failure.status).toBe(400);
    expect(failure.data.fieldErrors).toStrictEqual({
      adviserId: "Choose an adviser.",
    });
    expect(failure.data.error).toBe("Choose an adviser.");

    await renderPage(failure.data);
    assertRenderedBulkErrors({
      absentFieldMessages: [
        "Choose at least one section course.",
        "Keep the reason shorter.",
      ],
      adviserMessage: "Choose an adviser.",
      alert: "Choose an adviser.",
      fieldMessagesInDomOrder: ["Choose an adviser."],
    });
    expect(harness.bulkReassign).not.toHaveBeenCalled();
  });

  it("renders only an empty selection error with an otherwise valid payload", async () => {
    const failure = await submit([
      ["adviserId", "adviser-1"],
      ["reason", "Because"],
    ]);

    expect(failure.status).toBe(400);
    expect(failure.data.fieldErrors).toStrictEqual({
      ids: "Choose at least one section course.",
    });
    expect(failure.data.error).toBe("Choose at least one section course.");

    await renderPage(failure.data);
    assertRenderedBulkErrors({
      absentFieldMessages: ["Choose an adviser.", "Keep the reason shorter."],
      alert: "Choose at least one section course.",
      fieldMessagesInDomOrder: ["Choose at least one section course."],
      idsMessage: "Choose at least one section course.",
    });
    expect(harness.bulkReassign).not.toHaveBeenCalled();
  });

  it("renders only an overlong reason error with an otherwise valid payload", async () => {
    const failure = await submit([
      ["adviserId", "adviser-1"],
      ["reason", longReason],
      ["sectionCourseId", "section-1"],
    ]);

    expect(failure.status).toBe(400);
    expect(failure.data.fieldErrors).toStrictEqual({
      reason: "Keep the reason shorter.",
    });
    expect(failure.data.error).toBe("Keep the reason shorter.");

    await renderPage(failure.data);
    assertRenderedBulkErrors({
      absentFieldMessages: [
        "Choose an adviser.",
        "Choose at least one section course.",
      ],
      alert: "Keep the reason shorter.",
      fieldMessagesInDomOrder: ["Keep the reason shorter."],
      reasonMessage: "Keep the reason shorter.",
    });
    expect(harness.bulkReassign).not.toHaveBeenCalled();
  });
});
