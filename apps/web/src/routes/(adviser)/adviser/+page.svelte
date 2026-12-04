<script lang="ts">
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import { z } from "zod";
  import ClipboardListIcon from "@lucide/svelte/icons/clipboard-list";
  import FileCheckIcon from "@lucide/svelte/icons/file-check";
  import FolderCheckIcon from "@lucide/svelte/icons/folder-check";

  import {
    Banner,
    EmptyState,
    NoticeCard,
    PageHeader,
    StatusBadge,
    SummaryCard,
  } from "#lib/components/app/index.js";
  import type { StatusTone } from "#lib/components/app/types.js";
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
    formatDateRange,
    statusLabel,
    warTone
  } from "#lib/ojt/format.js";
  import type { AdviserDashboardView, NoticeView } from "#lib/ojt/views.js";

  import type { PageProps } from "./$types";

  const noticeSchema = z.object({
    createdAt: z.string(),
    id: z.string(),
    readAt: z.string().nullable(),
    relatedId: z.string().nullable(),
    relatedType: z.string().nullable(),
    status: z.enum(["queued", "sent", "failed"]),
    subject: z.string(),
    template: z.string(),
  }) satisfies z.ZodType<NoticeView>;

  const hasDashboardValue = (result: {
    ok: boolean;
    value?: unknown;
  }): result is { ok: true; value: AdviserDashboardView } =>
    result.ok && "value" in result && result.value !== undefined;

  const hasFailure = (result: {
    ok: boolean;
    failure?: { message: unknown };
  }): result is { ok: false; failure: { message: string } } =>
    !result.ok &&
    "failure" in result &&
    result.failure !== undefined &&
    typeof result.failure.message === "string";

  const warStatusSchema = z.enum([
    "draft",
    "hours_recorded",
    "in_review",
    "none",
    "returned",
  ]);

  let { data, form }: PageProps = $props();

  const dashboard = $derived(
    hasDashboardValue(data.dashboard) ? data.dashboard.value : null
  );

  const dashboardFailure = $derived(
    hasFailure(data.dashboard)
      ? data.dashboard.failure.message
      : "The queue is not available."
  );

  const notices = $derived.by(() => {
    const board = z
      .object({ ok: z.literal(true), value: z.array(noticeSchema) })
      .safeParse(data.notices);

    if (board.success) {
      return { ok: true as const, value: board.data.value };
    }

    const failure = z
      .object({ failure: z.object({ message: z.string() }) })
      .safeParse(data.notices);

    return {
      ok: false as const,
      failure: {
        message: failure.success
          ? failure.data.failure.message
          : "The notices are not available.",
      },
    };
  });

  const noticeLinks = new Map<string, { href: string; label: string }>([
    [
      "war_submission",
      { href: "/adviser/war", label: "Open the weekly report queue" },
    ],
    [
      "narrative_report",
      { href: "/adviser/placements", label: "Open the students" },
    ],
    [
      "clearance_submission",
      { href: "/adviser/placements", label: "Open the students" },
    ],
  ]);

  const weekTone = (status: string) => {
    const parsed = warStatusSchema.safeParse(status);

    return (parsed.success ? warTone[parsed.data] : "neutral") satisfies StatusTone;
  };
</script>

<svelte:head>
  <title>Adviser dashboard · Catalyst</title>
</svelte:head>

<div class="space-y-6">
  <PageHeader
    description="Your assigned students, the initial folders, the signed weekly reports, and the finished reports."
    title="Adviser work"
  >
    {#snippet actions()}
      <Button href="/adviser/reviews">
        Open the review queue
        <ArrowRightIcon class="size-4" aria-hidden="true" />
      </Button>
    {/snippet}
  </PageHeader>

  <NoticeCard
    links={noticeLinks}
    markReadAction="?/markRead"
    actionResult={form}
    notices={notices}
    scope={data.scope}
    title="Notices"
    unread={data.counts.unread}
  />

  {#if !dashboard}
    <Banner
      description={dashboardFailure}
      title="The queue is not available"
      tone="warning"
    />
  {:else if dashboard}
    <div class="grid gap-4 sm:grid-cols-3">
      <SummaryCard
        hint="Signed reports that wait for a decision."
        icon={ClipboardListIcon}
        label="Signed weekly reports"
        tone={dashboard.counts.war > 0 ? "attention" : "neutral"}
        value={String(dashboard.counts.war)}
      />
      <SummaryCard
        hint="Initial folders that wait for clearance."
        icon={FolderCheckIcon}
        label="Initial folders"
        tone={dashboard.counts.clearances > 0 ? "warning" : "neutral"}
        value={String(dashboard.counts.clearances)}
      />
      <SummaryCard
        hint="Finished Narrative Reports that wait for a decision."
        icon={FileCheckIcon}
        label="Narrative Reports"
        tone={dashboard.counts.narratives > 0 ? "warning" : "neutral"}
        value={String(dashboard.counts.narratives)}
      />
    </div>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Signed weekly reports</CardTitle>
        <CardDescription>
          Record the hours from the signed copy. A report without a signature does not count.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#if dashboard.warQueue.length === 0}
          <EmptyState description="New signed reports appear here." title="No report waits" />
        {:else}
          {#each dashboard.warQueue.slice(0, 5) as week (week.id)}
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">{week.studentName}</p>
                <p class="text-[13px] text-muted-foreground">
                  Week {week.weekNumber} · {formatDateRange(week.weekStart, week.weekEnd)}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <StatusBadge label={statusLabel(week.status)} tone={weekTone(week.status)} />
                <Button href={`/adviser/war/${week.id}`} size="sm" variant="outline">
                  Review
                </Button>
              </div>
            </div>
          {/each}
          <Button href="/adviser/reviews?kind=war" variant="outline">
            See all signed weeks
          </Button>
        {/if}
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Waiting for the folder check</CardTitle>
        <CardDescription>
          A portal application and an outside company lead to the same check.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#if dashboard.clearances.length === 0}
          <p class="text-sm text-muted-foreground">No folder waits for a decision.</p>
        {:else}
          {#each dashboard.clearances.slice(0, 5) as clearance (clearance.id)}
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">{clearance.studentName ?? "Student not named"}</p>
                <p class="text-[13px] text-muted-foreground">
                  {clearance.companyName} · sent {formatDate(clearance.submittedAt)}
                </p>
              </div>
              <Button
                href="/adviser/reviews?kind=folders"
                size="sm"
                variant="outline"
              >
                Review the folder
              </Button>
            </div>
          {/each}
        {/if}
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle class="text-lg font-semibold">Waiting for the report decision</CardTitle>
        <CardDescription>
          Accept only when the recorded hours meet the current program target.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-3">
        {#if dashboard.narratives.length === 0}
          <p class="text-sm text-muted-foreground">No finished report waits.</p>
        {:else}
          {#each dashboard.narratives.slice(0, 5) as narrative (narrative.id)}
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
              <div class="min-w-0">
                <p class="text-sm font-semibold text-foreground">{narrative.studentName}</p>
                <p class="text-[13px] text-muted-foreground">
                  Revision {narrative.revision} · sent {formatDate(narrative.submittedAt)}
                </p>
              </div>
              <Button
                href="/adviser/reviews?kind=narratives"
                size="sm"
                variant="outline"
              >
                Review the report
              </Button>
            </div>
          {/each}
        {/if}
      </CardContent>
    </Card>
  {/if}
</div>
