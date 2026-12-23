import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
import CircleDashedIcon from "@hugeicons/core-free-icons/CircleDashedIcon";
import FormIcon from "@hugeicons/core-free-icons/FormIcon";
import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
import UsersIcon from "@hugeicons/core-free-icons/UsersIcon";
import { getLocalTimeZone, today } from "@internationalized/date";
import type { DateValue } from "@internationalized/date";
import {
  columnFacetingFeature,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnVisibilityFeature,
  createCoreRowModel,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  createTable,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
} from "@tanstack/svelte-table";
import type { Row } from "@tanstack/svelte-table";
import { flushSync, tick } from "svelte";
import type { Snippet } from "svelte";
import { toast } from "svelte-sonner";

import { settle } from "#lib/settle.js";

import { submitDemoName } from "./catalog.remote.js";

export type HeadSnippet = Snippet<[string, string, string]>;

export type DemoSnippet = Snippet<[string, Snippet]>;

type ToneName = "success" | "info" | "warning" | "danger" | "neutral";

interface PostingRow {
  id: string;
  title: string;
  company: string;
  program: string;
  status: string;
  applicants: number;
  posted: string;
}

interface FlexStatusTone {
  [status: string]: ToneName;
}

interface FlexColumnIcons {
  [columnId: string]: typeof FormIcon;
}

const tz = getLocalTimeZone();

const isStringValue = (value: unknown): value is string =>
  typeof value === "string";

export const inputValue = (event: Event) =>
  event.currentTarget instanceof HTMLInputElement
    ? event.currentTarget.value
    : "";

const flexCollectMoved = (before: Map<string, number>) => {
  const moved: HTMLElement[] = [];

  for (const el of document.querySelectorAll<HTMLElement>("[data-flex-col]")) {
    const id = el.dataset["flexCol"];
    const prev = id === undefined ? undefined : before.get(id);

    if (id === undefined || prev === undefined) {
      continue;
    }

    const delta = prev - el.getBoundingClientRect().left;

    if (delta === 0) {
      continue;
    }

    el.classList.add("ds-flip-setup");
    el.style.setProperty("--ds-flip-x", `${delta}px`);
    moved.push(el);
  }

  return moved;
};

export class DesignSystemCatalogModel {
  calendarValue = $state<DateValue>(today(tz));
  rangeValue = $state<{
    start: DateValue | undefined;
    end: DateValue | undefined;
  }>({
    start: today(tz),
    end: undefined,
  });
  checkboxChecked = $state(true);
  switchChecked = $state(false);
  radioValue = $state("card");
  selectValue = $state("apple");
  sliderValue = $state(40);
  otpValue = $state("");
  motionOn = $state(false);
  listStatusFilter = $state("");
  togglePressed = $state(false);
  toggleGroupValue = $state("left");
  tabsValue = $state("account");
  accordionValue = $state("one");
  collapsibleOpen = $state(false);
  commandOpen = $state(false);
  pageState = $state(1);
  demoName = $state("");
  demoEmail = $state("");
  submitting = $state(false);

  submitDemo = async (event: SubmitEvent) => {
    event.preventDefault();
    flushSync();
    this.submitting = true;

    const result = await settle(
      async () => await submitDemoName(this.demoName)
    );

    this.submitting = false;

    if (!result.ok) {
      toast.error("Something went wrong.");
    } else if (result.value.status === "error") {
      toast.error(result.value.message);
    } else {
      toast.success(`Saved ${result.value.name}`);
    }
  };

  colorTokens: [string, string][] = [
    ["background", "--background"],
    ["foreground", "--foreground"],
    ["primary", "--primary"],
    ["primary foreground", "--primary-foreground"],
    ["secondary", "--secondary"],
    ["muted", "--muted"],
    ["muted foreground", "--muted-foreground"],
    ["accent", "--accent"],
    ["destructive", "--destructive"],
    ["border", "--border"],
    ["input", "--input"],
    ["ring", "--ring"],
    ["card", "--card"],
    ["popover", "--popover"],
    ["chart 1", "--chart-1"],
    ["chart 2", "--chart-2"],
    ["chart 3", "--chart-3"],
    ["chart 4", "--chart-4"],
    ["chart 5", "--chart-5"],
    ["sidebar", "--sidebar"],
  ];

  stateTones = [
    {
      name: "success",
      classes: "bg-state-success-soft text-state-success-ink",
      tokens: "--state-success-soft / --state-success-ink",
      values: [
        "Verified",
        "Approved",
        "Accepted",
        "Offer accepted",
        "Active",
        "Completed",
        "Published",
      ],
    },
    {
      name: "info",
      classes: "bg-state-info-soft text-state-info-ink",
      tokens: "--state-info-soft / --state-info-ink",
      values: [
        "Under review",
        "Pending review",
        "Pending requirements",
        "Pending deployment",
        "Pending completion review",
        "Offered",
        "Shortlisted",
      ],
    },
    {
      name: "warning",
      classes: "bg-state-warning-soft text-state-warning-ink",
      tokens: "--state-warning-soft / --state-warning-ink",
      values: ["Needs revision"],
    },
    {
      name: "danger",
      classes: "bg-state-danger-soft text-state-danger-ink",
      tokens: "--state-danger-soft / --state-danger-ink",
      values: ["Rejected", "Declined", "Suspended", "Terminated"],
    },
    {
      name: "neutral",
      classes: "bg-state-neutral-soft text-state-neutral-ink",
      tokens: "--state-neutral-soft / --state-neutral-ink",
      values: [
        "Draft",
        "Submitted",
        "Pending",
        "Withdrawn",
        "Expired",
        "Closed",
        "Inactive",
        "Archived",
      ],
    },
  ];

  toneClasses = {
    success: "bg-state-success-soft text-state-success-ink",
    info: "bg-state-info-soft text-state-info-ink",
    warning: "bg-state-warning-soft text-state-warning-ink",
    danger: "bg-state-danger-soft text-state-danger-ink",
    neutral: "bg-state-neutral-soft text-state-neutral-ink",
  } as const;

  statusEnumMap: {
    name: string;
    values: { value: string; tone: ToneName }[];
  }[] = [
    {
      name: "UserStatus",
      values: [
        { value: "pending_activation", tone: "info" },
        { value: "active", tone: "success" },
        { value: "deactivated", tone: "warning" },
        { value: "archived", tone: "neutral" },
      ],
    },
    {
      name: "TermStatus",
      values: [
        { value: "upcoming", tone: "info" },
        { value: "active", tone: "success" },
        { value: "closed", tone: "neutral" },
        { value: "archived", tone: "neutral" },
      ],
    },
    {
      name: "ProgramStatus",
      values: [
        { value: "active", tone: "success" },
        { value: "inactive", tone: "neutral" },
        { value: "archived", tone: "neutral" },
      ],
    },
    {
      name: "SectionStatus",
      values: [
        { value: "active", tone: "success" },
        { value: "archived", tone: "neutral" },
      ],
    },
    {
      name: "EnrollmentStatus",
      values: [
        { value: "enrolled", tone: "success" },
        { value: "inactive", tone: "neutral" },
        { value: "graduated", tone: "success" },
        { value: "withdrawn", tone: "neutral" },
      ],
    },
    {
      name: "AdviserAssignmentStatus",
      values: [
        { value: "active", tone: "success" },
        { value: "revoked", tone: "warning" },
        { value: "superseded", tone: "neutral" },
      ],
    },
    {
      name: "RepresentativeStatus",
      values: [
        { value: "active", tone: "success" },
        { value: "replaced", tone: "neutral" },
      ],
    },
    {
      name: "CompanyStatus",
      values: [
        { value: "draft", tone: "neutral" },
        { value: "pending_verification", tone: "info" },
        { value: "needs_revision", tone: "warning" },
        { value: "verified", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "suspended", tone: "danger" },
        { value: "inactive", tone: "neutral" },
        { value: "archived", tone: "neutral" },
      ],
    },
    {
      name: "CompanyDocumentStatus",
      values: [
        { value: "submitted", tone: "info" },
        { value: "accepted", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "superseded", tone: "neutral" },
      ],
    },
    {
      name: "EmployerClaimStatus",
      values: [
        { value: "pending", tone: "info" },
        { value: "needs_revision", tone: "warning" },
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "cancelled", tone: "neutral" },
      ],
    },
    {
      name: "ProtectedChangeStatus",
      values: [
        { value: "pending", tone: "info" },
        { value: "under_review", tone: "info" },
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "cancelled", tone: "neutral" },
        { value: "superseded", tone: "neutral" },
      ],
    },
    {
      name: "PostingStatus",
      values: [
        { value: "draft", tone: "neutral" },
        { value: "pending_review", tone: "info" },
        { value: "needs_revision", tone: "warning" },
        { value: "approved", tone: "success" },
        { value: "published", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "closed", tone: "neutral" },
        { value: "inactive", tone: "neutral" },
        { value: "archived", tone: "neutral" },
      ],
    },
    {
      name: "ApplicationStatus",
      values: [
        { value: "submitted", tone: "info" },
        { value: "under_review", tone: "info" },
        { value: "shortlisted", tone: "info" },
        { value: "offered", tone: "info" },
        { value: "offer_accepted", tone: "success" },
        { value: "offer_declined", tone: "danger" },
        { value: "rejected", tone: "danger" },
        { value: "withdrawn", tone: "neutral" },
        { value: "closed", tone: "neutral" },
        { value: "expired", tone: "neutral" },
      ],
    },
    {
      name: "OfferStatus",
      values: [
        { value: "pending", tone: "info" },
        { value: "accepted", tone: "success" },
        { value: "declined", tone: "danger" },
        { value: "expired", tone: "neutral" },
        { value: "withdrawn", tone: "neutral" },
      ],
    },
    {
      name: "ExternalPlacementStatus",
      values: [
        { value: "draft", tone: "neutral" },
        { value: "submitted", tone: "info" },
        { value: "under_review", tone: "info" },
        { value: "needs_revision", tone: "warning" },
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "withdrawn", tone: "neutral" },
        { value: "confirmed", tone: "success" },
      ],
    },
    {
      name: "ExternalCompanyReviewStatus",
      values: [
        { value: "pending", tone: "info" },
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "revision_requested", tone: "warning" },
        { value: "not_required", tone: "neutral" },
      ],
    },
    {
      name: "PlacementStatus",
      values: [
        { value: "pending_requirements", tone: "info" },
        { value: "pending_deployment", tone: "info" },
        { value: "active", tone: "success" },
        { value: "inactive", tone: "warning" },
        { value: "pending_completion_review", tone: "info" },
        { value: "completed", tone: "success" },
        { value: "cancelled", tone: "neutral" },
        { value: "terminated", tone: "danger" },
      ],
    },
    {
      name: "PlacementRequestStatus",
      values: [
        { value: "pending", tone: "info" },
        { value: "under_review", tone: "info" },
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "cancelled", tone: "neutral" },
      ],
    },
    {
      name: "ComplaintStatus",
      values: [
        { value: "submitted", tone: "info" },
        { value: "under_investigation", tone: "warning" },
        { value: "resolved", tone: "success" },
        { value: "dismissed", tone: "neutral" },
      ],
    },
    {
      name: "DocumentSubmissionStatus",
      values: [
        { value: "pending_submission", tone: "neutral" },
        { value: "submitted", tone: "info" },
        { value: "under_review", tone: "info" },
        { value: "needs_revision", tone: "warning" },
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "superseded", tone: "neutral" },
        { value: "waived", tone: "neutral" },
      ],
    },
    {
      name: "JournalStatus",
      values: [
        { value: "draft", tone: "neutral" },
        { value: "saved", tone: "success" },
      ],
    },
    {
      name: "TimeRecordStatus",
      values: [
        { value: "draft", tone: "neutral" },
        { value: "submitted", tone: "info" },
        { value: "needs_revision", tone: "warning" },
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "voided", tone: "neutral" },
      ],
    },
    {
      name: "WeeklyReportStatus",
      values: [
        { value: "draft", tone: "neutral" },
        { value: "submitted", tone: "info" },
        { value: "needs_revision", tone: "warning" },
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
      ],
    },
    {
      name: "AnnouncementStatus",
      values: [
        { value: "draft", tone: "neutral" },
        { value: "published", tone: "success" },
        { value: "archived", tone: "neutral" },
      ],
    },
    {
      name: "ThreadStatus",
      values: [
        { value: "open", tone: "info" },
        { value: "closed", tone: "neutral" },
        { value: "archived", tone: "neutral" },
      ],
    },
    {
      name: "PrivacyRequestStatus",
      values: [
        { value: "pending", tone: "info" },
        { value: "under_review", tone: "info" },
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "fulfilled", tone: "success" },
      ],
    },
    {
      name: "ScanStatus",
      values: [
        { value: "pending", tone: "warning" },
        { value: "clean", tone: "success" },
        { value: "infected", tone: "danger" },
      ],
    },
    {
      name: "JobStatus",
      values: [
        { value: "pending", tone: "neutral" },
        { value: "processing", tone: "info" },
        { value: "retry", tone: "warning" },
        { value: "completed", tone: "success" },
        { value: "failed", tone: "danger" },
      ],
    },
    {
      name: "RequirementStatus",
      values: [
        { value: "active", tone: "success" },
        { value: "archived", tone: "neutral" },
      ],
    },
    {
      name: "PlacementRequestType",
      values: [
        { value: "cancellation", tone: "danger" },
        { value: "termination", tone: "danger" },
        { value: "transfer", tone: "info" },
        { value: "detail_correction", tone: "warning" },
      ],
    },
    {
      name: "VerificationDecision",
      values: [
        { value: "approved", tone: "success" },
        { value: "rejected", tone: "danger" },
        { value: "revision_requested", tone: "warning" },
        { value: "suspended", tone: "danger" },
        { value: "reactivated", tone: "success" },
      ],
    },
    {
      name: "FileVisibility",
      values: [
        { value: "private", tone: "warning" },
        { value: "public", tone: "info" },
      ],
    },
    {
      name: "PlacementSource",
      values: [
        { value: "internal", tone: "info" },
        { value: "external", tone: "warning" },
      ],
    },
    {
      name: "CompanySource",
      values: [
        { value: "employer_registered", tone: "info" },
        { value: "student_submitted", tone: "warning" },
      ],
    },
    {
      name: "PostingSkillType",
      values: [
        { value: "required", tone: "info" },
        { value: "preferred", tone: "neutral" },
      ],
    },
  ];

  programs = [
    { code: "BSA", name: "Accountancy" },
    { code: "BSAIS", name: "Accounting Information System" },
    { code: "BSAT", name: "Accounting Technology" },
    { code: "BSBA", name: "Business Administration" },
    { code: "BSCE", name: "Civil Engineering" },
    { code: "BSCRIM", name: "Criminology" },
    { code: "BAEL", name: "English Language — Mass Communication" },
    { code: "BSHM", name: "Hospitality Management" },
    { code: "BSIS", name: "Information Systems" },
    { code: "BSPSYCH", name: "Psychology" },
    { code: "BEEd", name: "Elementary Education" },
    { code: "BSEd", name: "Secondary Education" },
    { code: "BPEd", name: "Physical Education" },
  ];

  flexPostings: PostingRow[] = [
    {
      id: "POST-0142",
      title: "Frontend intern",
      company: "TechShift Solutions",
      program: "BSIS",
      status: "Published",
      applicants: 42,
      posted: "2026-07-01",
    },
    {
      id: "POST-0143",
      title: "Data analyst intern",
      company: "Metro Analytics",
      program: "BSAIS",
      status: "Pending review",
      applicants: 0,
      posted: "2026-07-03",
    },
    {
      id: "POST-0144",
      title: "QA intern",
      company: "BrightLab QA",
      program: "BSIS",
      status: "Draft",
      applicants: 0,
      posted: "2026-07-05",
    },
    {
      id: "POST-0145",
      title: "Network support intern",
      company: "CebuNet",
      program: "BSAT",
      status: "Published",
      applicants: 18,
      posted: "2026-06-28",
    },
    {
      id: "POST-0146",
      title: "Marketing assistant",
      company: "Northwind Retail",
      program: "BSBA",
      status: "Needs revision",
      applicants: 3,
      posted: "2026-07-02",
    },
    {
      id: "POST-0147",
      title: "Civil site trainee",
      company: "BuildRight Constructors",
      program: "BSCE",
      status: "Published",
      applicants: 25,
      posted: "2026-06-20",
    },
    {
      id: "POST-0148",
      title: "Payroll clerk",
      company: "PrimeLedger",
      program: "BSA",
      status: "Closed",
      applicants: 31,
      posted: "2026-05-15",
    },
    {
      id: "POST-0149",
      title: "Hotel operations trainee",
      company: "Palm Bay Resorts",
      program: "BSHM",
      status: "Pending review",
      applicants: 0,
      posted: "2026-07-06",
    },
    {
      id: "POST-0150",
      title: "UX research assistant",
      company: "Studio North",
      program: "BSPSYCH",
      status: "Published",
      applicants: 12,
      posted: "2026-06-25",
    },
    {
      id: "POST-0151",
      title: "DevOps intern",
      company: "CloudForge",
      program: "BSIS",
      status: "Published",
      applicants: 57,
      posted: "2026-07-04",
    },
    {
      id: "POST-0152",
      title: "Teacher aide",
      company: "Lincoln Learning Center",
      program: "BEEd",
      status: "Draft",
      applicants: 0,
      posted: "2026-07-07",
    },
    {
      id: "POST-0153",
      title: "Security liaison",
      company: "HarborWatch",
      program: "BSCRIM",
      status: "Needs revision",
      applicants: 5,
      posted: "2026-07-05",
    },
  ];

  flexStatusTone: FlexStatusTone = {
    Published: "success",
    "Pending review": "info",
    "Needs revision": "warning",
    Draft: "neutral",
    Closed: "neutral",
  };

  flexTable = createTable(
    (() => {
      const features = tableFeatures({
        rowSortingFeature,
        rowPaginationFeature,
        globalFilteringFeature,
        columnFilteringFeature,
        columnFacetingFeature,
        rowSelectionFeature,
        columnVisibilityFeature,
        columnOrderingFeature,
        columnPinningFeature,
        coreRowModel: createCoreRowModel(),
        filteredRowModel: createFilteredRowModel(),
        sortedRowModel: createSortedRowModel(),
        paginatedRowModel: createPaginatedRowModel(),
      });

      type FlexFeatures = typeof features;

      const options = {
        data: this.flexPostings,
        features,
        columns: [
          { id: "select", enableSorting: false, enableHiding: false },
          {
            accessorKey: "title",
            header: "Title",
            filterFn: (
              row: Row<FlexFeatures, PostingRow>,
              columnId: string,
              value: string
            ) =>
              String(row.getValue(columnId) ?? "")
                .toLowerCase()
                .includes(value.toLowerCase()),
          },
          {
            accessorKey: "company",
            header: "Company",
            filterFn: (
              row: Row<FlexFeatures, PostingRow>,
              columnId: string,
              value: string
            ) =>
              String(row.getValue(columnId) ?? "")
                .toLowerCase()
                .includes(value.toLowerCase()),
          },
          {
            accessorKey: "program",
            header: "Program",
            filterFn: (
              row: Row<FlexFeatures, PostingRow>,
              columnId: string,
              value: string
            ) =>
              String(row.getValue(columnId) ?? "")
                .toLowerCase()
                .includes(value.toLowerCase()),
          },
          {
            accessorKey: "status",
            header: "Status",
            filterFn: (
              row: Row<FlexFeatures, PostingRow>,
              columnId: string,
              value: string[]
            ) =>
              value.length === 0 ||
              value.includes(row.getValue<string>(columnId)),
          },
          {
            accessorKey: "applicants",
            header: "Applicants",
            filterFn: (
              row: Row<FlexFeatures, PostingRow>,
              columnId: string,
              value: string
            ) =>
              String(row.getValue(columnId) ?? "")
                .toLowerCase()
                .includes(value.toLowerCase()),
          },
          {
            accessorKey: "posted",
            header: "Posted",
            filterFn: (
              row: Row<FlexFeatures, PostingRow>,
              columnId: string,
              value: string
            ) =>
              String(row.getValue(columnId) ?? "")
                .toLowerCase()
                .includes(value.toLowerCase()),
          },
        ],
      };

      Object.defineProperty(options, "data", {
        enumerable: true,
        get: () => this.flexPostings,
      });

      return options;
    })()
  );

  flexSetSearch = (e: Event) => {
    const target = e.currentTarget;

    if (target instanceof HTMLInputElement) {
      this.flexTable.setGlobalFilter(target.value);
    }
  };

  flexToggleStatus = (status: string, checked: boolean) => {
    const column = this.flexTable.getColumn("status");
    const raw: unknown = column?.getFilterValue();

    const current: string[] = Array.isArray(raw)
      ? raw.filter((item): item is string => typeof item === "string")
      : [];

    column?.setFilterValue(
      checked ? [...current, status] : current.filter((s) => s !== status)
    );
  };

  flexStatusFilter = () => {
    const raw: unknown = this.flexTable.getColumn("status")?.getFilterValue();

    return (
      Array.isArray(raw)
        ? raw.filter((item): item is string => typeof item === "string")
        : []
    ) satisfies readonly string[];
  };

  flexFilterText = (columnId: string) => {
    const raw: unknown = this.flexTable.getColumn(columnId)?.getFilterValue();

    return isStringValue(raw) ? raw : "";
  };

  flexResetFilters = () => {
    this.flexTable.setGlobalFilter("");
    this.flexTable.getColumn("status")?.setFilterValue(undefined);
  };

  flexColumnIcons: FlexColumnIcons = {
    title: FormIcon,
    company: Building02Icon,
    program: GraduationCapIcon,
    status: CircleDashedIcon,
    applicants: UsersIcon,
    posted: Calendar01Icon,
  };

  flexColumnTextFilter = (columnId: string, value: string) => {
    this.flexTable
      .getColumn(columnId)
      ?.setFilterValue(value === "" ? undefined : value);
  };

  flexPinRank = (id: string) => {
    if (id === "select") {
      return -1000;
    }

    const pinning = this.flexTable.atoms.columnPinning.get();
    const li = (pinning.start ?? []).indexOf(id);

    if (li !== -1) {
      return li - 100;
    }

    const ri = (pinning.end ?? []).indexOf(id);

    if (ri !== -1) {
      return 100 + ri;
    }

    return 0;
  };

  flexOrderedHeaders = () => {
    const headers = this.flexTable
      .getHeaderGroups()
      .flatMap((g) => g.headers.filter((h) => h.column.getIsVisible()));

    const pinning = this.flexTable.atoms.columnPinning.get();
    const byId = new Map(headers.map((h) => [h.column.id, h]));

    const pick = (ids: string[] | undefined) =>
      (ids ?? []).flatMap((id) => {
        const h = byId.get(id);

        return h ? [h] : [];
      });

    const pinned = new Set([...(pinning.start ?? []), ...(pinning.end ?? [])]);

    const ordered = [
      ...pick(pinning.start),
      ...headers.filter((h) => !pinned.has(h.column.id)),
      ...pick(pinning.end),
    ];

    const sel = ordered.find((h) => h.column.id === "select");

    return sel ? [sel, ...ordered.filter((h) => h !== sel)] : ordered;
  };

  flexIsRightEdgeColumn = (id: string) => {
    const visible = this.flexOrderedHeaders()
      .map((h) => h.column.id)
      .filter((columnId) => columnId !== "select");

    return visible.indexOf(id) >= visible.length - 2;
  };

  flexDragId = $state<string | null>(null);
  flexOverId = $state<string | null>(null);
  flexFlipTimer: number | undefined;
  flexFlipToken = 0;

  flexDragStart = (e: DragEvent, id: string) => {
    this.flexDragId = id;

    if (e.dataTransfer) {
      e.dataTransfer.setData("text/plain", id);
      e.dataTransfer.effectAllowed = "move";
      const ghost = document.createElement("div");
      ghost.textContent = id.charAt(0).toUpperCase() + id.slice(1);
      ghost.className = "ds-drag-ghost";
      document.body.append(ghost);
      e.dataTransfer.setDragImage(ghost, 24, 18);
      window.setTimeout(() => {
        ghost.remove();
      }, 0);
    }
  };

  flexDragOver = (e: DragEvent, id: string) => {
    if (id === "select") {
      this.flexOverId = null;

      return;
    }

    e.preventDefault();

    if (e.dataTransfer !== null) {
      e.dataTransfer.dropEffect = "move";
    }

    this.flexOverId = id;
  };

  flexBeginFlip = (ids: string[]) => {
    this.flexFlipToken += 1;

    const flipToken = this.flexFlipToken;

    if (this.flexFlipTimer !== undefined) {
      window.clearTimeout(this.flexFlipTimer);
    }

    for (const el of document.querySelectorAll<HTMLElement>(
      "[data-flex-col]"
    )) {
      el.classList.remove("ds-flip-setup", "ds-flip-animate");
      el.style.removeProperty("--ds-flip-x");
    }

    const before = new Map<string, number>();

    for (const el of document.querySelectorAll<HTMLElement>(
      "[data-flex-col]"
    )) {
      const id = el.dataset["flexCol"];

      if (id !== undefined && !before.has(id)) {
        before.set(id, el.getBoundingClientRect().left);
      }
    }

    this.flexTable.setColumnOrder(ids);

    return { before, flipToken };
  };

  flexAnimateMoved = (moved: HTMLElement[], flipToken: number) => {
    requestAnimationFrame(() => {
      for (const el of moved) {
        el.classList.remove("ds-flip-setup");
        el.classList.add("ds-flip-animate");
      }

      this.flexFlipTimer = window.setTimeout(() => {
        if (flipToken !== this.flexFlipToken) {
          return;
        }

        for (const el of moved) {
          el.classList.remove("ds-flip-animate");
          el.style.removeProperty("--ds-flip-x");
        }
      }, 320);
    });
  };

  flexDrop = async (e: DragEvent, targetId: string) => {
    e.preventDefault();

    const dragged = this.flexDragId;

    this.flexOverId = null;

    const pointerEl = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("th[data-flex-col]");

    const effectiveTargetId = pointerEl?.dataset["flexCol"] ?? targetId;

    if (
      dragged === null ||
      dragged === effectiveTargetId ||
      effectiveTargetId === "select"
    ) {
      return;
    }

    const displayIds = this.flexOrderedHeaders().map((h) => h.column.id);

    const ids = [
      ...displayIds,
      ...this.flexTable
        .getAllColumns()
        .map((c) => c.id)
        .filter((id) => !displayIds.includes(id)),
    ];

    const from = ids.indexOf(dragged);
    const to = ids.indexOf(effectiveTargetId);

    if (from === -1 || to === -1) {
      return;
    }

    ids.splice(from, 1);
    ids.splice(to, 0, dragged);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.flexTable.setColumnOrder(ids);
      this.flexDragId = null;

      return;
    }

    const { before, flipToken } = this.flexBeginFlip(ids);

    this.flexDragId = null;
    await tick();

    const moved = flexCollectMoved(before);

    if (moved.length === 0) {
      return;
    }

    this.flexAnimateMoved(moved, flipToken);
  };

  flexDragEnd = () => {
    this.flexDragId = null;
    this.flexOverId = null;
  };

  roles = [
    { label: "Admin", slug: "admin" },
    { label: "Company Auditor", slug: "auditor" },
    { label: "Company Representative", slug: "company_representative" },
    { label: "Student", slug: "student" },
    { label: "Adviser", slug: "adviser" },
  ];

  requirementStages = [
    { label: "Pre-deployment", slug: "pre-deployment" },
    { label: "During", slug: "during" },
    { label: "Completion", slug: "completion" },
  ];

  announcementScopes = [
    { label: "Section", slug: "section" },
    { label: "Year level", slug: "year-level" },
    { label: "Program", slug: "program" },
    { label: "Term", slug: "term" },
    { label: "System-wide", slug: "system-wide" },
  ];

  chartConfig = {
    value: { label: "Applications", color: "var(--chart-1)" },
  };
  chartData = [
    { month: "Jan", value: 42 },
    { month: "Feb", value: 68 },
    { month: "Mar", value: 55 },
    { month: "Apr", value: 91 },
    { month: "May", value: 74 },
    { month: "Jun", value: 110 },
  ];

  tableRows = [
    ["INV001", "Paid", "$250.00"],
    ["INV002", "Pending", "$150.00"],
    ["INV003", "Unpaid", "$350.00"],
    ["INV004", "Paid", "$450.00"],
  ];

  constructor() {
    this.flexTable.setPageSize(5);
  }
}
