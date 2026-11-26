<script lang="ts">
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import BookOpenIcon from "@lucide/svelte/icons/book-open";
  import ClipboardListIcon from "@lucide/svelte/icons/clipboard-list";
  import ClockIcon from "@lucide/svelte/icons/clock";
  import GraduationCapIcon from "@lucide/svelte/icons/graduation-cap";

  import {
    Banner,
    EmptyState,
    NoticeCard,
    PageHeader,
    StatusBadge,
    SummaryCard,
  } from "#lib/components/app/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
  } from "#lib/components/ui/card/index.js";
  import {
    clearanceTone,
    formatDate,
    formatDuration,
    formatHoursTarget,
    statusLabel,
    warTone,
    weekLabel
  } from "#lib/ojt/format.js";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const placement = $derived(data.placement.ok ? data.placement.value : null);
  const hours = $derived(data.hours.ok ? data.hours.value : null);
  const clearance = $derived(data.clearance.ok ? data.clearance.value : null);
  const weeks = $derived(data.warWeeks.ok ? data.warWeeks.value : []);

  const recordedWeeks = $derived(
    weeks.filter((week) => week.status === "hours_recorded")
  );
  const openWeeks = $derived(
    weeks.filter((week) => week.status === "in_review")
  );
  const returnedWeeks = $derived(
    weeks.filter((week) => week.status === "returned")
  );

  const targetReached = $derived(
    hours !== null &&
      hours.targetMinutes !== null &&
      hours.recordedMinutes >= hours.targetMinutes
  );

  /**
   * A past end time ends a notice without a sweep. The core list already hides
   * an ended row, so this guards the time between the query and the render.
   */
  const announcementIsEnded = (notice: {
    endsAt: string | null;
    status: "posted" | "removed" | "expired";
  }) =>
    notice.status !== "posted" ||
    (notice.endsAt !== null &&
      new Date(notice.endsAt).getTime() <= Date.now());

  const nextStep = $derived.by(() => {
    if (clearance?.state === "returned") {
      return {
        description:
          "The adviser named the item to correct. Bring the full, corrected set.",
        href: "/student/placement",
        label: "Correct the initial folder",
        title: "Fix the initial folder"
      };
    }
    if (clearance?.state !== "cleared") {
      return {
        description:
          "Use the adviser-signed endorsement, resume, and draft MOA. The adviser clears the folder before you start.",
        href: "/student/placement",
        label: "Open the initial folder",
        title: "Prepare the initial folder"
      };
    }
    if (returnedWeeks.length > 0) {
      return {
        description:
          "Get a new supervisor signature on the corrected week, then upload the signed copy.",
        href: "/student/war",
        label: "Open weekly reports",
        title: "Upload the corrected week"
      };
    }
    if (targetReached) {
      return {
        description:
          "Download the PEF, then upload the finished OJT Narrative Report.",
        href: "/student/records",
        label: "Open OJT records",
        title: "Finish the OJT records"
      };
    }
    return {
      description:
        "Add the week, print it for the supervisor signature, then upload the signed copy.",
      href: "/student/war",
      label: "Open weekly reports",
      title: "Report your week"
    };
  });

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
  <PageHeader
    description="Your own OJT record. Only recorded hours count toward the program target."
    title="Your OJT record"
  >
    {#snippet actions()}
      <Button href={nextStep.href}>
        {nextStep.label}
        <ArrowRightIcon class="size-4" aria-hidden="true" />
      </Button>
    {/snippet}
  </PageHeader>

  <Banner
    description={nextStep.description}
    title={nextStep.title}
    tone="info"
  />

  {#if !data.hours.ok}
    <Banner
      description={data.hours.failure.message}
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
        {#if clearance === null}
          <p class="text-sm text-muted-foreground">
            The initial folder shows here after the adviser opens your record.
          </p>
        {:else}
          <div class="grid gap-2 text-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-muted-foreground">Folder state</span>
              <StatusBadge
                label={statusLabel(clearance.state)}
                tone={clearanceTone[clearance.state]}
              />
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

        <Button href="/student/placement" variant="outline">Open the initial folder</Button>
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
          <p class="text-sm text-muted-foreground">{data.warWeeks.failure.message}</p>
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
                  tone={warTone[week.status]}
                />
              </li>
            {/each}
          </ul>
        {/if}

        <Button href="/student/war" variant="outline">Open weekly reports</Button>
      </CardContent>
    </Card>
  </div>

  <NoticeCard
    links={{
      "clearance_submission": { href: "/student/placement", label: "Open the initial folder" },
      "narrative_report": { href: "/student/records", label: "Open OJT records" },
      "war_submission": { href: "/student/war", label: "Open weekly reports" },
    }}
    markReadAction="?/markRead"
    notices={data.notices}
    title="Notices"
    unread={data.counts.unread}
  />

  <Card>
    <CardHeader>
      <CardTitle class="text-lg font-semibold">Instructions from your adviser</CardTitle>
      <CardDescription>
        Your adviser posts orientation and hours-check notices here.
      </CardDescription>
    </CardHeader>
    <CardContent>
      {#if !data.announcements.ok && data.announcements.failure.code !== "UNAVAILABLE"}
        <p class="text-sm text-muted-foreground">
          {data.announcements.failure.message}
        </p>
      {:else if !data.announcements.ok || data.announcements.value.length === 0}
        <p class="text-sm text-muted-foreground">
          No announcement yet. Read the forms and instructions while you wait.
        </p>
      {:else}
        <ul class="grid gap-3">
          {#each data.announcements.value as announcement (announcement.id)}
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
