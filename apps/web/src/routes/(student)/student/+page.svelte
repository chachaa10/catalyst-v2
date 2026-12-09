<script lang="ts">
  import { refreshAll } from "$app/navigation";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import BookOpenIcon from "@lucide/svelte/icons/book-open";
  import FolderIcon from "@lucide/svelte/icons/folder";
  import RotateCwIcon from "@lucide/svelte/icons/rotate-cw";
  import UploadIcon from "@lucide/svelte/icons/upload";
  import { z } from "zod";

  import { Banner, EmptyState, StatusBadge } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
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

  const targetReached = $derived(
    hours !== null &&
      hours.targetMinutes !== null &&
      hours.recordedMinutes >= hours.targetMinutes
  );

  const hoursTargetMinutes = $derived(hours?.targetMinutes ?? null);

  const hoursRemainingMinutes = $derived(
    hours !== null && hoursTargetMinutes !== null
      ? Math.max(0, hoursTargetMinutes - hours.recordedMinutes)
      : null
  );

  const hoursPercent = $derived.by(() => {
    if (hours === null || hoursTargetMinutes === null) {
      return null;
    }

    if (hoursTargetMinutes === 0) {
      return 100;
    }

    return Math.min(
      100,
      Math.round((hours.recordedMinutes / hoursTargetMinutes) * 100)
    );
  });

  const showBalance = $derived(
    hours !== null &&
      hoursTargetMinutes !== null &&
      hoursRemainingMinutes !== null
  );

  const remainingHeadline = $derived.by(() => {
    if (hoursRemainingMinutes === null) {
      return null;
    }

    if (hoursRemainingMinutes >= 60) {
      return { unit: "h", value: Math.floor(hoursRemainingMinutes / 60) };
    }

    return { unit: "min", value: hoursRemainingMinutes };
  });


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

  {#if hoursFailure !== null && hoursFailure.code !== "NOT_FOUND"}
    <Banner
      description={hoursFailure.message}
      title="Hours are not available"
      tone="warning"
    />
  {/if}

  <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
    <div class="flex flex-col gap-4 lg:col-span-2">
      <section aria-label="Next action" class="rounded-2xl bg-card p-5 sm:p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <StatusBadge label={nextAction.label} tone={nextTone ?? "neutral"} />
          {#if hoursPercent !== null}
            <span
              class="rounded-full bg-success-soft px-2.5 py-1 text-meta font-semibold text-success-ink tabular-nums"
            >
              {hoursPercent}% recorded
            </span>
          {/if}
        </div>

        {#if showBalance && remainingHeadline !== null}
          <p class="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span
              class="text-6xl font-semibold tabular-nums tracking-[-0.02em] text-wallet-deep sm:text-7xl"
            >
              {remainingHeadline.value}
            </span>
            <span
              class="text-2xl font-semibold text-wallet-accent sm:text-3xl"
            >
              {remainingHeadline.unit} left
            </span>
          </p>
          <p
            class="mt-2 text-sm font-normal tabular-nums text-muted-foreground"
          >
            {targetReached
              ? `${formatDuration(hours?.recordedMinutes)} recorded · Target reached`
              : `${formatDuration(hours?.recordedMinutes)} recorded · target ${formatHoursTarget(hoursTargetMinutes)}`}
          </p>
        {:else}
          <h2
            class="mt-5 text-3xl font-semibold text-balance text-foreground sm:text-4xl"
          >
            {nextAction.title}
          </h2>
        {/if}

        {#if hours !== null && hoursTargetMinutes !== null && hoursPercent !== null}
          <div
            class="mt-4 h-3 rounded-full bg-primary-soft"
            role="progressbar"
            aria-label={`Hours progress: ${formatDuration(hours.recordedMinutes)} recorded of ${formatHoursTarget(hoursTargetMinutes)} target`}
            aria-valuemin={0}
            aria-valuemax={hoursTargetMinutes}
            aria-valuenow={Math.min(
              hours.recordedMinutes,
              hoursTargetMinutes
            )}
            aria-valuetext={`${formatDuration(hours.recordedMinutes)} recorded of ${formatHoursTarget(hoursTargetMinutes)} target`}
          >
            <div
              class="h-full rounded-full bg-wallet-accent"
              style:width={`${hoursPercent}%`}
            ></div>
          </div>
          <div
            class="mt-2 flex justify-between text-meta font-normal tabular-nums text-muted-foreground"
          >
            <span>0 h</span>
            <span>{formatHoursTarget(hoursTargetMinutes)} target</span>
          </div>
        {/if}

        <div class="mt-5">
          {#if showBalance}
            <h2 class="text-xl font-semibold text-balance text-foreground">
              {nextAction.title}
            </h2>
          {/if}
          <p
            class="mt-2 max-w-[65ch] text-sm leading-6 font-normal text-muted-foreground"
          >
            {nextAction.description}
          </p>
          <div class="mt-5 flex flex-wrap items-center gap-3">
            {#if nextAction.action}
              <Button href={nextAction.action.href} size="lg">
                {nextAction.action.label}
                <ArrowRightIcon class="size-4" aria-hidden="true" />
              </Button>
            {:else}
              <p class="text-sm font-normal text-muted-foreground">
                The status must load before this screen asks for any document.
              </p>
            {/if}
            {#if nextAction.retry}
              <Button
                disabled={retrying}
                onclick={retryStatus}
                type="button"
                variant="outline"
              >
                <RotateCwIcon class="size-4" aria-hidden="true" />
                {retrying ? "Retrying" : "Retry"}
              </Button>
            {/if}
          </div>
        </div>
      </section>

      <div class="divide-y divide-border/70 rounded-2xl bg-card">
        {#if nextAction.action?.href !== "/student/war"}
          <a
            href="/student/war"
            class="flex min-h-11 items-center gap-3 px-4 py-3 transition-colors hover:bg-primary-soft/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <BookOpenIcon
              class="size-5 shrink-0 text-primary-ink"
              aria-hidden="true"
            />
            <span class="text-sm font-semibold text-foreground">
              Open weekly reports
            </span>
            <span class="text-sm font-normal text-muted-foreground">
              Create and send
            </span>
            <ArrowRightIcon
              class="ml-auto size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </a>
        {/if}
        <a
          href="/student/war/upload"
          class="flex min-h-11 items-center gap-3 px-4 py-3 transition-colors hover:bg-primary-soft/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <UploadIcon
            class="size-5 shrink-0 text-primary-ink"
            aria-hidden="true"
          />
          <span class="text-sm font-semibold text-foreground">
            Upload signed WAR
          </span>
          <span class="text-sm font-normal text-muted-foreground">
            Signed copy
          </span>
          <ArrowRightIcon
            class="ml-auto size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </a>
        <a
          href="/student/placement"
          class="flex min-h-11 items-center gap-3 px-4 py-3 transition-colors hover:bg-primary-soft/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <FolderIcon
            class="size-5 shrink-0 text-primary-ink"
            aria-hidden="true"
          />
          <span class="text-sm font-semibold text-foreground">
            Initial folder
          </span>
          <span class="text-sm font-normal text-muted-foreground">
            Clearance folder
          </span>
          <ArrowRightIcon
            class="ml-auto size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </a>
      </div>

      <section
        aria-labelledby="weekly-reports-heading"
        class="rounded-2xl bg-card p-5 sm:p-6"
      >
        <div class="flex items-center justify-between gap-4">
          <h2
            id="weekly-reports-heading"
            class="text-lg font-semibold text-foreground"
          >
            Recent weekly reports
          </h2>
          <a
            href="/student/war"
            class="inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-primary-ink hover:underline hover:underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            View all weeks
          </a>
        </div>

        {#if !data.warWeeks.ok}
          <p class="mt-3 text-sm font-normal text-muted-foreground">
            {warFailure?.message}
          </p>
        {:else if recentWeeks.length === 0}
          <EmptyState
            class="mt-4"
            description="A week shows here after you save a draft or upload a signed report."
            title="No weeks yet"
          />
        {:else}
          <ul class="mt-2 divide-y divide-border">
            {#each recentWeeks as week (week.id)}
              <li
                class="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div class="min-w-0">
                  <p class="text-sm font-semibold text-foreground">
                    {weekLabel(week.weekNumber, week.weekStart)}
                  </p>
                  {#if week.status === "hours_recorded" && week.totalMinutes !== null}
                    {#if week.decidedAt}
                      <p
                        class="text-sm font-normal tabular-nums text-muted-foreground"
                      >
                        Recorded {formatDate(week.decidedAt)}
                      </p>
                    {/if}
                  {:else}
                    <p
                      class="text-sm font-normal tabular-nums text-muted-foreground"
                    >
                      {statusLabel(week.status)}
                    </p>
                  {/if}
                </div>
                <div class="flex items-center gap-3">
                  {#if week.status === "hours_recorded" && week.totalMinutes !== null}
                    <span
                      class="text-sm font-semibold tabular-nums text-success-ink"
                    >
                      +{formatDuration(week.totalMinutes)}
                    </span>
                  {/if}
                  <StatusBadge
                    label={statusLabel(week.status)}
                    tone={warToneOf(week.status) ?? "neutral"}
                  />
                </div>
              </li>
            {/each}
          </ul>
        {/if}

      </section>

    </div>

    <div class="flex flex-col gap-4">
      <section
        aria-labelledby="placement-heading"
        class="rounded-2xl bg-card p-5 sm:p-6"
      >
        <h2
          id="placement-heading"
          class="text-lg font-semibold text-foreground"
        >
          Placement
        </h2>

        {#if !data.clearance.ok}
          <p class="mt-3 text-sm font-normal text-muted-foreground">
            The folder status did not load. Retry the read in the next action panel. Do not send a new folder.
          </p>
        {:else if clearance === null}
          <p class="mt-3 text-sm font-normal text-muted-foreground">
            No folder record shows here yet. A live placement means the adviser
            cleared the folder before the start.
          </p>
        {/if}

        {#if clearance !== null || placement !== null}
          <dl class="mt-4 grid gap-3 text-sm">
            {#if clearance !== null}
              <div class="flex items-baseline justify-between gap-4">
                <dt class="font-normal text-muted-foreground">Host</dt>
                <dd class="font-semibold text-foreground">
                  {clearance.hostName}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-4">
                <dt class="font-normal text-muted-foreground">Adviser</dt>
                <dd class="font-semibold text-foreground">
                  {clearance.adviserName ?? "—"}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-4">
                <dt class="font-normal text-muted-foreground">Route</dt>
                <dd class="font-semibold text-foreground">
                  {clearance.route === "portal"
                    ? "Catalyst posting"
                    : "Outside company"}
                </dd>
              </div>
            {/if}
            {#if placement !== null}
              {#if placement.companyName !== clearance?.hostName}
                <div class="flex items-baseline justify-between gap-4">
                  <dt class="font-normal text-muted-foreground">Company</dt>
                  <dd class="font-semibold text-foreground">
                    {placement.companyName}
                  </dd>
                </div>
              {/if}
              <div class="flex items-baseline justify-between gap-4">
                <dt class="font-normal text-muted-foreground">Supervisor</dt>
                <dd class="font-semibold text-foreground">
                  {placement.supervisorName ?? "Supervisor not named"}
                </dd>
              </div>
              <div class="flex items-baseline justify-between gap-4">
                <dt class="font-normal text-muted-foreground">Started</dt>
                <dd class="font-semibold text-foreground">
                  {formatDate(placement.startedAt)}
                </dd>
              </div>
            {/if}
          </dl>
        {/if}

        {#if data.clearance.ok && !opensTheFolder && clearance !== null}
          <Button class="mt-4" href="/student/placement" variant="outline">
            Open the initial folder
          </Button>
        {/if}
      </section>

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

      <section
        aria-labelledby="announcements-heading"
        class="rounded-2xl bg-card p-5 sm:p-6"
      >
    <h2
      id="announcements-heading"
      class="text-lg font-semibold text-foreground"
    >
      Instructions from your adviser
    </h2>

    {#if announcementFailure !== null && announcementFailure.code !== "UNAVAILABLE"}
      <p class="mt-3 text-sm font-normal text-muted-foreground">
        {announcementFailure.message}
      </p>
    {:else if !data.announcements.ok || announcements.length === 0}
      <p class="mt-3 text-sm font-normal text-muted-foreground">
        No announcement yet. Read the forms and instructions while you wait.
      </p>
    {:else}
      <ul class="mt-4 grid gap-3">
        {#each announcements as announcement (announcement.id)}
          {@const ended = announcementIsEnded(announcement)}
          <li>
            <div class="flex flex-wrap items-start justify-between gap-2">
              <p class="text-sm font-semibold text-foreground">
                {announcement.title}
              </p>
              <span class="text-sm font-normal text-muted-foreground">
                {ended ? "Ended" : "Posted"}
              </span>
            </div>
            <p class="mt-1 text-sm leading-6 font-normal text-muted-foreground">
              {announcement.body}
            </p>
            <p class="mt-1 text-sm font-normal text-muted-foreground">
              {formatDate(announcement.postedAt)} ·
              {announcement.sectionCourseCode}
              {#if announcement.endsAt}
                · ends {formatDate(announcement.endsAt)}
              {/if}
            </p>
          </li>
        {/each}
      </ul>
    {/if}
      </section>
    </div>
  </div>
</div>
