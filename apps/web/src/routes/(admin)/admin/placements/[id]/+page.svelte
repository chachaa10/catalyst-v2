<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left"
  import History from "@lucide/svelte/icons/history"
  import {
    EmptyState,
    PageHeader,
    StatusBadge,
  } from "#lib/components/app/index.js"
  import type { StatusTone } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import ActionFeedback from "#lib/feedback/action-feedback.svelte"
  import { withoutBracketHint } from "#lib/feedback/action-toast.ts"
  import {
    Card,
    CardContent,
    CardHeader,
  } from "#lib/components/ui/card/index.js"
  import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
  } from "#lib/components/ui/tabs/index.js"
  import { formatDate, formatStatus } from "#lib/admin/format.ts"
  import { z } from "zod"

  import EndPlacementCard from "./end-placement-card.svelte"
  import HandoverPlacementCard from "./handover-placement-card.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  type Placement = PageProps["data"]["placement"]

  let savedPlacement = $state<Placement | null>(null)
  let localNotice = $state<{ text: string; tone: "error" | "success" } | null>(null)
  let announce = $state("")

  const placement = $derived(savedPlacement ?? data.placement)

  const notice = $derived(
    form && "notice" in form && form.notice
      ? form.notice
      : localNotice
  )
  
  const failureNotice = $derived(
    notice && notice.tone === "error" ? withoutBracketHint(notice.text) : ""
  )

  const endFailure = $derived(failureNotice)
  const moveFailure = $derived(failureNotice)

  const isPlacement = (value: unknown): value is Placement =>
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "studentCode" in value &&
    typeof value.studentCode === "string" &&
    "totals" in value &&
    typeof value.totals === "object" &&
    value.totals !== null &&
    "evaluations" in value &&
    Array.isArray(value.evaluations)

  const placementSchema = z.custom<Placement>(isPlacement)

  const actionResultSchema = z
    .object({
      announce: z.string().optional(),
      notice: z
        .object({
          text: z.string(),
          tone: z.enum(["error", "success"]),
        })
        .optional(),
      placement: placementSchema.optional(),
    })
    .loose()

  interface PlacementActionData {
    announce?: string;
    notice?: { text: string; tone: "error" | "success" };
    placement?: Placement;
  }

  const onResult = (result: PlacementActionData) => {
    const parsed = actionResultSchema.safeParse(result)

    if (!parsed.success) {
      return
    }

    if (parsed.data.placement !== undefined) {
      savedPlacement = parsed.data.placement
    }

    if (parsed.data.notice !== undefined) {
      localNotice = parsed.data.notice
    }

    announce = parsed.data.announce ?? ""
  }

  let tab = $state("record")

  const statusTones = {
    active: "active",
    completed: "success",
    ended: "neutral",
    pending: "warning",
  } as const satisfies Record<string, StatusTone>

  const toneFor = (status: string) =>
    (status === "active" ||
    status === "completed" ||
    status === "ended" ||
    status === "pending"
      ? statusTones[status]
      : "neutral") satisfies StatusTone

  const remainingHours = $derived(
    Math.max(0, placement.totals.courseHours - placement.totals.approvedHours)
  )

  const submitted = $derived(
    placement.evaluations.filter((evaluation) => evaluation.status === "submitted")
  )

  const auditHref = $derived(
    `/admin/audit?targetType=placement&targetId=${placement.id}`
  )
</script>

<svelte:head>
  <title>Placement {placement.studentCode} · Catalyst</title>
</svelte:head>

<div class="grid gap-6">
  <PageHeader
    description={`${placement.companyName} / ${formatDate(placement.startsAt)} to ${formatDate(placement.endsAt)}`}
    title={`Placement ${placement.studentCode}`}
  >
    {#snippet breadcrumb()}
      <Button href="/admin/placements" variant="ghost" class="min-h-11 w-fit -ml-3">
        <ArrowLeft class="size-4" aria-hidden="true" />
        Back to placements
      </Button>
    {/snippet}
    {#snippet actions()}
      <Button class="h-10" href={auditHref} variant="outline">
        <History class="size-4" aria-hidden="true" />
        View the audit trail
      </Button>
    {/snippet}
  </PageHeader>

  <p aria-live="polite" class="sr-only">{announce}</p>
  <ActionFeedback notice={failureNotice ? null : notice} />

  <dl class="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-4">
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">State</dt>
      <dd class="mt-1">
        <StatusBadge label={formatStatus(placement.status)} tone={toneFor(placement.status)} />
        <span class="mt-1 block text-[13px] text-muted-foreground">Adviser {placement.adviserName}</span>
      </dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Approved hours</dt>
      <dd class="mt-1">
        <span class="block font-semibold text-foreground tabular-nums">{placement.totals.approvedHours}</span>
        <span class="block text-[13px] text-muted-foreground">
          {placement.totals.courseHours === 0
            ? "No course hours target is set."
            : `${remainingHours} of ${placement.totals.courseHours} hours remain`}
        </span>
      </dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Evaluations</dt>
      <dd class="mt-1">
        <span class="block font-semibold text-foreground tabular-nums">
          {submitted.length} of {placement.evaluations.length}
        </span>
        <span class="block text-[13px] text-muted-foreground">Both evaluations are needed.</span>
      </dd>
    </div>
    <div class="min-w-0">
      <dt class="text-sm font-medium text-muted-foreground">Completion</dt>
      <dd class="mt-1">
        <StatusBadge
          label={formatStatus(placement.completionStatus)}
          tone={toneFor(placement.completionStatus)}
        />
        <span class="mt-1 block text-[13px] text-muted-foreground">
          {placement.employerConfirmed
            ? "The employer confirmed the completion."
            : "No employer confirmation is recorded."}
        </span>
      </dd>
    </div>
  </dl>

  <Tabs bind:value={tab}>
    <TabsList>
      <TabsTrigger value="record">Record</TabsTrigger>
      <TabsTrigger value="evaluation">Evaluation</TabsTrigger>
      <TabsTrigger value="completion">Completion</TabsTrigger>
    </TabsList>

    <TabsContent class="grid gap-4 pt-4" value="record">
      <Card class="gap-3 py-4">
        <CardHeader class="px-4">
          <h2 class="text-xl leading-snug font-semibold">Placement record</h2>
        </CardHeader>
        <CardContent class="grid gap-2 px-4 text-sm">
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">State</span>
            <StatusBadge
              label={formatStatus(placement.status)}
              tone={toneFor(placement.status)}
            />
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">Student ID</span>
            <span class="font-medium text-foreground">{placement.studentCode}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">Company</span>
            <span class="font-medium text-foreground">{placement.companyName}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">Adviser of record</span>
            <span class="font-medium text-foreground">{placement.adviserName}</span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">Supervisor</span>
            <span class="font-medium text-foreground">
              {placement.supervisorName ?? "Not recorded"}
            </span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">Starts</span>
            <span class="font-medium text-foreground">
              {formatDate(placement.startsAt)}
            </span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">Ends</span>
            <span class="font-medium text-foreground">
              {formatDate(placement.endsAt)}
            </span>
          </div>
        </CardContent>
      </Card>

      {#if placement.status === "active" && data.canEnd}
        <EndPlacementCard failure={endFailure} onResult={onResult} values={data.values.end} />
      {/if}

      {#if placement.status === "active" && data.canMove}
        <HandoverPlacementCard
          advisers={data.advisers}
          currentAdviser={placement.adviserName}
          failure={moveFailure}
          onResult={onResult}
          values={data.values.move}
        />
      {/if}
    </TabsContent>

    <TabsContent class="grid gap-3 pt-4" value="evaluation">
      <h2 class="text-xl leading-snug font-semibold">Evaluations</h2>
      {#if placement.evaluations.length === 0}
        <EmptyState
          description="An evaluation appears after the employer or the adviser submits it."
          title="No evaluation exists yet"
        />
      {:else}
        {#each placement.evaluations as evaluation (evaluation.id)}
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
            <p class="text-sm font-medium text-foreground">
              {formatStatus(evaluation.evaluatorRole)} evaluation
            </p>
            <StatusBadge label={formatStatus(evaluation.status)} tone="neutral" />
          </div>
        {/each}
        <p class="text-[13px] text-muted-foreground">
          The OJT Adviser owns the evaluation and the completion decision.
        </p>
      {/if}
    </TabsContent>

    <TabsContent class="grid gap-3 pt-4" value="completion">
      <Card class="gap-3 py-4">
        <CardHeader class="px-4">
          <h2 class="text-xl font-semibold">Completion</h2>
        </CardHeader>
        <CardContent class="grid gap-2 px-4 text-sm">
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">State</span>
            <StatusBadge
              label={formatStatus(placement.completionStatus)}
              tone={toneFor(placement.completionStatus)}
            />
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">Approved hours</span>
            <span class="font-medium text-foreground">
              {placement.totals.approvedHours} of {placement.totals.courseHours}
            </span>
          </div>
          <div class="flex justify-between gap-4">
            <span class="text-muted-foreground">Employer confirmation</span>
            <span class="font-medium text-foreground">
              {placement.employerConfirmed ? "Recorded" : "None"}
            </span>
          </div>
        </CardContent>
      </Card>

      <p class="text-[13px] text-muted-foreground">
        The OJT Adviser decides completion. An Admin does not override an adviser decision.
      </p>
    </TabsContent>
  </Tabs>
</div>
