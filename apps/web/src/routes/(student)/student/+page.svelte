<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import BookOpenIcon from "@lucide/svelte/icons/book-open";
  import ClipboardListIcon from "@lucide/svelte/icons/clipboard-list";
  import ClockIcon from "@lucide/svelte/icons/clock";
  import GraduationCapIcon from "@lucide/svelte/icons/graduation-cap";
  import RotateCwIcon from "@lucide/svelte/icons/rotate-cw";
  import { z } from "zod";

  import {
    Banner,
    EmptyState,
    StatusBadge,
    SummaryCard,
  } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import {
    formatDate,
    formatDuration,
    formatHoursTarget,
    statusLabel,
    warTone,
    weekLabel
  } from "#lib/ojt/format.js";
  import { nextStudentAction } from "#lib/ojt/student-home.js";
  import type { ReadResult } from "#lib/ojt/student-home.js";
  import type { ClearanceView } from "#lib/ojt/views.js";

  import StudentNotices from "./student-notices.svelte";
  import type { PageProps } from "./$types";

  let { data, form }: PageProps = $props();

  const failureSchema = z.object({
    code: z.enum([
      "UNAVAILABLE",
      "VALIDATION",
      "UNAUTHORIZED",
      "FORBIDDEN",
      "NOT_FOUND",
      "CONFLICT",
      "DATABASE",
      "INTERNAL",
    ]),
    message: z.string(),
  });

  const failureOf = (result: { ok: boolean }) => {
    const parsed = failureSchema.safeParse(
      "failure" in result ? result.failure : undefined
    );

    return parsed.success ? parsed.data : null;
  };

  const readResultOf = <T>(result: { ok: boolean; value?: T | null }) => {
    if (!result.ok || !("value" in result) || result.value === undefined) {
      return { ok: false } satisfies ReadResult<T | null>;
    }

    return { ok: true, value: result.value } satisfies ReadResult<T | null>;
  };

  const toneSchema = z.enum([
    "active",
    "attention",
    "danger",
    "neutral",
    "success",
    "warning",
  ]);

  const toneOf = (value: string) => {
    const parsed = toneSchema.safeParse(value);

    return parsed.success ? parsed.data : undefined;
  };

  const fileRefSchema = z.object({
    fileName: z.string(),
    href: z.string(),
    sizeBytes: z.number(),
  });

  const clearanceViewSchema = z.object({
    adviserName: z.string().nullable(),
    hostName: z.string(),
    requiredKinds: z.array(
      z.enum([
        "company_acceptance",
        "memorandum_of_agreement",
        "statement_of_co_responsibility",
      ])
    ),
    route: z.enum(["outside", "portal"]),
    state: z.enum(["cleared", "needs_review", "none", "returned"]),
    submissions: z.array(
      z.object({
        decidedAt: z.string().nullable(),
        decision: z.enum(["cleared", "in_review", "returned"]),
        evidence: z.array(
          z.object({
            file: fileRefSchema,
            kind: z.enum([
              "company_acceptance",
              "memorandum_of_agreement",
              "statement_of_co_responsibility",
            ]),
          })
        ),
        id: z.string(),
        returnReason: z.string().nullable(),
        revision: z.number(),
        submittedAt: z.string(),
      })
    ),
  });

  const warStatusSchema = z.enum([
    "draft",
    "hours_recorded",
    "in_review",
    "none",
    "returned",
  ]);

  const warWeekSchema = z.object({
    decidedAt: z.string().nullable(),
    id: z.string(),
    returnReason: z.string().nullable(),
    revision: z.number(),
    signedFile: fileRefSchema.nullable(),
    status: warStatusSchema,
    studentName: z.string(),
    submittedAt: z.string().nullable(),
    totalMinutes: z.number().nullable(),
    weekEnd: z.string(),
    weekNumber: z.number(),
    weekStart: z.string(),
  });

  interface WarWeekSource {
    decidedAt: string | null;
    id: string;
    returnReason: string | null;
    revision: number;
    signedFile: unknown;
    status: string;
    studentName: string;
    submittedAt: string | null;
    totalMinutes: number | null;
    weekEnd: string;
    weekNumber: number;
    weekStart: string;
  }

  const warWeeksOf = (
    value: readonly WarWeekSource[] | null | undefined
  ) => {
    const parsed = z.array(warWeekSchema).safeParse(value);

    return parsed.success ? parsed.data : [];
  };

  const warToneOf = (status: string) => {
    const parsed = warStatusSchema.safeParse(status);

    return parsed.success ? warTone[parsed.data] : undefined;
  };

  const clearanceResult = $derived.by(() => {
    const source = data.clearance;

    if (!source.ok || !("value" in source)) {
      return { ok: false } satisfies ReadResult<ClearanceView | null>;
    }

    if (source.value === null) {
      return { ok: true, value: null } satisfies ReadResult<ClearanceView | null>;
    }

    const parsed = clearanceViewSchema.safeParse(source.value);

    return parsed.success
      ? ({ ok: true, value: parsed.data } satisfies ReadResult<ClearanceView | null>)
      : ({ ok: false } satisfies ReadResult<ClearanceView | null>);
  });

  const clearance = $derived(clearanceResult.ok ? clearanceResult.value : null);

  const hoursResult = $derived(readResultOf(data.hours));

  const hours = $derived(hoursResult.ok ? hoursResult.value : null);

  const placementResult = $derived(readResultOf(data.placement));

  const placement = $derived(placementResult.ok ? placementResult.value : null);

  const warWeeksResult = $derived(readResultOf(data.warWeeks));

  const weeks = $derived(
    warWeeksOf(warWeeksResult.ok ? warWeeksResult.value : [])
  );

  const hoursFailure = $derived(failureOf(data.hours));

  const warFailure = $derived(failureOf(data.warWeeks));

  const announcementFailure = $derived(failureOf(data.announcements));

  const announcementsResult = $derived(readResultOf(data.announcements));

  const announcements = $derived(
    announcementsResult.ok ? (announcementsResult.value ?? []) : []
  );

  const recordedWeeks = $derived(
    weeks.filter((week) => week.status === "hours_recorded")
  );

  const openWeeks = $derived(
    weeks.filter((week) => week.status === "in_review")
  );

  const targetReached = $derived(
    hours !== null &&
      hours.targetMinutes !== null &&
      hours.recordedMinutes >= hours.targetMinutes
  );

  
  const announcementIsEnded = (notice: {
    endsAt: string | null;
    status: "posted" | "removed" | "expired";
  }) =>
    notice.status !== "posted" ||
    (notice.endsAt !== null &&
      new Date(notice.endsAt).getTime() <= Date.now());

  const nextAction = $derived(
    nextStudentAction({
      clearance: clearanceResult,
      hasPlacement: placement !== null,
      ojtComplete: placement?.status === "completed",
      targetReached,
      weeks
    })
  );

  const nextTone = $derived(toneOf(nextAction.tone));

  const opensTheFolder = $derived(
    nextAction.action?.href === "/student/placement"
  );

  let retrying = $state(false);

  const retryStatus = async () => {
    retrying = true;
    await refreshAll();
    retrying = false;
  };

  const recentWeeks = $derived(
    weeks
      .toSorted((left, right) => right.weekNumber - left.weekNumber)
      .slice(0, 5)
  );
</script>

<svelte:head>
  <title>Student dashboard · Catalyst</title>
  <meta
    name="description"
    content="Your placement, recorded hours, initial folder, and weekly reports."
  />
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    description="Your own OJT record. Only recorded hours count toward the program target."
    title="Your OJT record"
  />

  <section aria-label="Next action">
    <Card>
      <CardHeader class="gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge label={nextAction.label} tone={nextTone ?? "neutral"} />
          <span class="text-[12px] font-medium text-muted-foreground">Next action</span>
        </div>
        <h2 class="text-xl font-semibold tracking-[-0.01em] text-foreground text-balance">
          {nextAction.title}
        </h2>
        <CardDescription class="max-w-[70ch] text-[15px] leading-6">
          {nextAction.description}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {#if nextAction.action}
          <Button href={nextAction.action.href} size="lg">
            {nextAction.action.label}
            <ArrowRightIcon class="size-4" aria-hidden="true" />
          </Button>
        {:else}
          <p class="text-sm text-muted-foreground">
            The status must load before this screen asks for any document.
          </p>
        {/if}
        {#if nextAction.retry}
          <Button
            class="mt-3"
            disabled={retrying}
            onclick={retryStatus}
            type="button"
            variant="outline"
          >
            <RotateCwIcon class="size-4" aria-hidden="true" />
            {retrying ? "Retrying" : "Retry"}
          </Button>
        {/if}
      </CardContent>
    </Card>
  </section>

  {#if hoursFailure !== null && hoursFailure.code !== "NOT_FOUND"}
    <Banner
      description={hoursFailure.message}
      title="Hours are not available"
      tone="warning"
    />
  {/if}

  <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <SummaryCard
      hint={
        hours === null
          ? "Recorded by the adviser from signed reports."
          : `Target: ${formatHoursTarget(hours.targetMinutes)}`
      }
      icon={ClockIcon}
      label="Recorded hours"
      tone={targetReached ? "success" : "active"}
      value={hours === null ? "—" : formatDuration(hours.recordedMinutes)}
    />
    <SummaryCard
      hint="Each reported week keeps its own status."
      icon={ClipboardListIcon}
      label="Weeks with hours"
      value={String(recordedWeeks.length)}
    />
    <SummaryCard
      hint="The adviser checks the signed file."
      icon={BookOpenIcon}
      label="Weeks in review"
      tone={openWeeks.length > 0 ? "warning" : "neutral"}
      value={String(openWeeks.length)}
    />
    <SummaryCard
      hint={
        placement === null
          ? "A placement shows here after the adviser clears your folder."
          : `${placement.companyName} · ${statusLabel(placement.status)}`
      }
      icon={GraduationCapIcon}
      label="Placement"
      tone={placement === null ? "neutral" : "success"}
      value={placement === null ? "Not started" : "Live"}
    />
  </div>

  <div class="grid gap-4 lg:grid-cols-2">
    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Placement and folder</CardTitle>
        <CardDescription>
          A company found outside Catalyst follows the same folder check.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        {#if !data.clearance.ok}
          <p class="text-sm text-muted-foreground">
            The folder status did not load. Retry the read in the next action panel. Do not send a new folder.
          </p>
        {:else if clearance === null}
          <p class="text-sm text-muted-foreground">
            No folder record shows here yet. A live placement means the adviser
            cleared the folder before the start.
          </p>
        {:else}
          <div class="grid gap-2 text-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground">Status</span>
              <StatusBadge label={nextAction.label} tone={nextTone ?? "neutral"} />
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground">Host</span>
              <span class="font-medium text-foreground">{clearance.hostName}</span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground">Adviser</span>
              <span class="font-medium text-foreground">{clearance.adviserName ?? "—"}</span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground">Route</span>
              <span class="font-medium text-foreground">
                {clearance.route === "portal" ? "Catalyst posting" : "Outside company"}
              </span>
            </div>
          </div>
        {/if}

        {#if placement}
          <div class="rounded-lg border border-border bg-muted/50 p-3 text-sm">
            <p class="font-semibold text-foreground">{placement.companyName}</p>
            <p class="text-muted-foreground">
              {placement.supervisorName ?? "Supervisor not named"} · {placement.programCode}
            </p>
            <p class="text-muted-foreground">Started {formatDate(placement.startedAt)}</p>
          </div>
        {/if}

        {#if data.clearance.ok && !opensTheFolder && clearance !== null}
          <Button href="/student/placement" variant="outline">
            Open the initial folder
          </Button>
        {/if}
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Weekly reports</CardTitle>
        <CardDescription>
          Your journal is private and separate from these reports.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        {#if !data.warWeeks.ok}
          <p class="text-sm text-muted-foreground">{warFailure?.message}</p>
        {:else if recentWeeks.length === 0}
          <EmptyState
            description="A week shows here after you save a draft or upload a signed report."
            title="No weeks yet"
          />
        {:else}
          <ul class="divide-y divide-border">
            {#each recentWeeks as week (week.id)}
              <li class="flex flex-wrap items-center justify-between gap-2 py-2">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-foreground">
                    {weekLabel(week.weekNumber, week.weekStart)}
                  </p>
                  <p class="text-[13px] text-muted-foreground">
                    {week.status === "hours_recorded" && week.totalMinutes !== null
                      ? `${formatDuration(week.totalMinutes)} recorded`
                      : statusLabel(week.status)}
                  </p>
                </div>
                <StatusBadge
                  label={statusLabel(week.status)}
                  tone={warToneOf(week.status) ?? "neutral"}
                />
              </li>
            {/each}
          </ul>
        {/if}

        <Button href="/student/war" variant="outline">Open weekly reports</Button>
      </CardContent>
    </Card>
  </div>

  <StudentNotices
    action="?/markRead"
    board={{ counts: data.counts, notices: data.notices }}
    {form}
    links={{
      "clearance_submission": { href: "/student/placement", label: "Open the initial folder" },
      "narrative_report": { href: "/student/records", label: "Open OJT records" },
      "war_submission": { href: "/student/war", label: "Open weekly reports" },
    }}
    scope={data.scope}
    title="Notices"
  />

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Instructions from your adviser</CardTitle>
      <CardDescription>
        Your adviser posts orientation and hours-check notices here.
      </CardDescription>
    </CardHeader>
    <CardContent>
      {#if announcementFailure !== null && announcementFailure.code !== "UNAVAILABLE"}
        <p class="text-sm text-muted-foreground">
          {announcementFailure.message}
        </p>
      {:else if !data.announcements.ok || announcements.length === 0}
        <p class="text-sm text-muted-foreground">
          No announcement yet. Read the forms and instructions while you wait.
        </p>
      {:else}
        <ul class="grid gap-3">
          {#each announcements as announcement (announcement.id)}
            {@const ended = announcementIsEnded(announcement)}
            <li class="rounded-lg border border-border bg-card p-3">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <p class="text-sm font-semibold text-foreground">
                  {announcement.title}
                </p>
                <span class="text-[12px] font-medium text-muted-foreground">
                  {ended ? "Ended" : "Posted"}
                </span>
              </div>
              <p class="mt-1 text-[13px] leading-5 text-muted-foreground">
                {announcement.body}
              </p>
              <p class="mt-1 text-[12px] text-muted-foreground">
                {formatDate(announcement.postedAt)} · {announcement.sectionCourseCode}
                {#if announcement.endsAt}
                  · ends {formatDate(announcement.endsAt)}
                {/if}
              </p>
            </li>
          {/each}
        </ul>
      {/if}
    </CardContent>
  </Card>
</div>
