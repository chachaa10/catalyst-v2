<script lang="ts">
  import {
    Banner,
    EmptyState,
    PageHeader,
    StatusBadge,
    SummaryCard,
  } from "#lib/components/app/index.js"
  import type { StatusTone } from "#lib/components/app/index.js"
  import { Button } from "#lib/components/ui/button/index.js"
  import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js"
  import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
  } from "#lib/components/ui/tabs/index.js"
  import { formatDate, formatStatus } from "#lib/admin/format.ts"

  import EndPlacementCard from "./end-placement-card.svelte"
  import MovePlacementCard from "./move-placement-card.svelte"
  import OverrideCompletionCard from "./override-completion-card.svelte"
  import ReopenEvaluationCard from "./reopen-evaluation-card.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const placement = $derived(data.placement)
  const notice = $derived(form?.notice ?? null)

  let tab = $state("record")

  const statusTones: Record<string, StatusTone> = {
    active: "success",
    completed: "active",
    ended: "neutral",
  }
  const toneFor = (status: string) => statusTones[status] ?? "neutral"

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

<div class="grid gap-6">
  <PageHeader
    description={`${placement.companyName} / ${formatDate(placement.startsAt)} to ${formatDate(placement.endsAt)}`}
    title={`Placement ${placement.studentCode}`}
  >
    {#snippet actions()}
      <Button href={auditHref} variant="outline">View the audit trail</Button>
    {/snippet}
  </PageHeader>

  {#if notice}
    <Banner
      description={notice.text}
      tone={notice.tone === "success" ? "success" : "error"}
    />
    <p class="sr-only" role="status">{notice.text}</p>
  {/if}

  <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
    <SummaryCard
      label="State"
      value={formatStatus(placement.status)}
      hint={`Adviser ${placement.adviserName}`}
    />
    <SummaryCard
      label="Approved hours"
      value={placement.totals.approvedHours}
      hint={`${remainingHours} of ${placement.totals.courseHours} hours remain`}
    />
    <SummaryCard
      label="Evaluations"
      value={`${submitted.length} of ${placement.evaluations.length}`}
      hint="Both evaluations are needed for the completion."
    />
    <SummaryCard
      label="Completion"
      value={formatStatus(placement.completionStatus)}
      hint={
        placement.employerConfirmed
          ? "The employer confirmed the completion."
          : "No employer confirmation is recorded."
      }
    />
  </div>

  <Tabs bind:value={tab}>
    <TabsList>
      <TabsTrigger value="record">Record</TabsTrigger>
      <TabsTrigger value="evaluation">Evaluation</TabsTrigger>
      <TabsTrigger value="completion">Completion</TabsTrigger>
    </TabsList>

    <TabsContent class="grid gap-4 pt-4" value="record">
      <Card class="gap-3 py-4">
        <CardHeader class="px-4">
          <CardTitle class="text-base">Placement record</CardTitle>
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
        <EndPlacementCard form={data.endForm} />
      {/if}

      {#if placement.status === "active" && data.canMove}
        <MovePlacementCard
          advisers={data.advisers}
          currentAdviser={placement.adviserName}
          form={data.moveForm}
        />
      {/if}
    </TabsContent>

    <TabsContent class="grid gap-3 pt-4" value="evaluation">
      {#if placement.evaluations.length === 0}
        <EmptyState
          description="An evaluation appears after the employer or the adviser submits it."
          title="No evaluation exists yet"
        />
      {:else}
        {#each placement.evaluations as evaluation (evaluation.id)}
          {#if evaluation.status === "submitted" && data.canReopen}
            <ReopenEvaluationCard
              form={data.reopenForms[evaluation.id]}
              role={evaluation.evaluatorRole}
              status={evaluation.status}
            />
          {:else}
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3">
              <p class="text-sm font-medium text-foreground">
                {formatStatus(evaluation.evaluatorRole)} evaluation
              </p>
              <StatusBadge label={formatStatus(evaluation.status)} tone="neutral" />
            </div>
          {/if}
        {/each}
      {/if}
    </TabsContent>

    <TabsContent class="grid gap-3 pt-4" value="completion">
      <Card class="gap-3 py-4">
        <CardHeader class="px-4">
          <CardTitle class="text-base">Completion</CardTitle>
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

      {#if placement.status === "active" && data.canOverride}
        <OverrideCompletionCard
          approvedHours={placement.totals.approvedHours}
          courseHours={placement.totals.courseHours}
          form={data.overrideForm}
        />
      {/if}
    </TabsContent>
  </Tabs>
</div>
