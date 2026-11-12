<script lang="ts">
  import { formatDate, formatMinutes, formatStatus, statusTone } from "#lib/admin/format.ts"
  import Button from "#lib/components/ui/button/button.svelte"

  import EmptyState from "#lib/ui/empty-state.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"

  import StatusDot from "#lib/ui/status-dot.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import type { PageProps } from "./$types"

  import PlacementActionForm from "./placement-action-form.svelte"
  import ReopenEvaluationForm from "./reopen-evaluation-form.svelte"
  import { endPlacementSchema, overrideCompletionSchema } from "./schema.js"

  let { data, form }: PageProps = $props()
  const placement = $derived(data.placement)
</script>

<PageHeader
  title="Placement details"
  description={`Student ${placement.studentCode} / ${formatStatus(placement.status)}`}
/>

<div class="flex flex-wrap items-center gap-3">
  <StatusDot
    label={formatStatus(placement.status)}
    tone={statusTone(placement.status)}
  />
  <span class="text-sm text-muted-foreground">Placement {placement.id}</span>
</div>

{#if form?.success}
  <Notice tone="success">Saved. The placement shows the latest change.</Notice>
{/if}

<SummaryBand
  items={[
    {
      label: "Status",
      tone: statusTone(placement.status),
      value: formatStatus(placement.status),
    },

    {
      label: "Completion",
      tone: statusTone(placement.completionStatus),
      value: formatStatus(placement.completionStatus),
    },

    { label: "Company", value: placement.companyName },

    { label: "Student code", value: placement.studentCode },

    { label: "Supervisor", value: placement.supervisorName ?? "Not recorded" },

    { label: "Minutes left", value: String(data.remainingMinutes) },
  ]}
/>

<div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
  <div class="space-y-6">
    <Panel padding="lg">
      <h2 class="text-xl font-semibold">Evaluations</h2>

      {#if placement.evaluations.length === 0}
        <EmptyState
          title="No evaluations exist yet"
          description="The employer submits an evaluation after the placement ends."
        />
      {:else}
        <ul class="mt-4 space-y-4">
          {#each placement.evaluations as evaluation (evaluation.id)}
            <li class="rounded-lg border border-border p-4">
              <div class="flex items-center justify-between gap-2">
                <p class="font-medium">{formatStatus(evaluation.evaluatorRole)}</p>
                {#if evaluation.status === "submitted"}
                  <span class="text-sm font-medium text-emerald-700">Submitted</span>
                {:else}
                  <span class="text-sm text-muted-foreground">Awaiting review</span>
                {/if}
              </div>

              {#if evaluation.status === "submitted"}
                <ReopenEvaluationForm
                  evaluationId={evaluation.id}
                  initial={data.reopenForms[evaluation.id]}
                />
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </Panel>

    {#if placement.status === "active"}
      <Panel padding="lg">
        <PlacementActionForm
          action="?/end"
          description="Ending stops all remaining course minutes at once."
          form={data.endForm}
          schema={endPlacementSchema}
          submitLabel="End placement"
          title="End placement"
          variant="danger"
        />
      </Panel>
    {/if}

    {#if placement.status === "active" && data.employerSubmitted}
      <Panel padding="lg">
        <PlacementActionForm
          action="?/override"
          description="Overriding approves the placement despite missing minutes."
          form={data.overrideForm}
          schema={overrideCompletionSchema}
          submitLabel="Override completion"
          title="Override completion"
        />
      </Panel>
    {/if}
  </div>

  <div class="space-y-6">
    <Panel padding="lg">
      <h2 class="text-xl font-semibold">Assignment</h2>
      <dl class="mt-3 space-y-2 text-sm">
        <div class="flex justify-between gap-4">
          <dt class="text-muted-foreground">Adviser</dt>
          <dd class="text-right font-medium">{placement.adviserName}</dd>
        </div>

        <div class="flex justify-between gap-4">
          <dt class="text-muted-foreground">Starts</dt>
          <dd class="text-right font-medium">{formatDate(placement.startsAt)}</dd>
        </div>

        <div class="flex justify-between gap-4">
          <dt class="text-muted-foreground">Ends</dt>
          <dd class="text-right font-medium">{formatDate(placement.endsAt)}</dd>
        </div>

        <div class="flex justify-between gap-4">
          <dt class="text-muted-foreground">Employer confirmed</dt>
          <dd class="text-right font-medium">
            {placement.employerConfirmed ? "Yes" : "No"}
          </dd>
        </div>
      </dl>
    </Panel>

    <Panel padding="lg">
      <h2 class="text-xl font-semibold">Course time</h2>
      <p class="mt-2 text-sm leading-6 text-muted-foreground">
        Approved: {formatMinutes(placement.totals.approvedMinutes)}.
      </p>

      <p class="mt-1 text-sm leading-6 text-muted-foreground">
        Course total: {formatMinutes(placement.totals.courseMinutes)}.
      </p>
      <p class="mt-1 text-sm leading-6 text-muted-foreground">
        {data.remainingMinutes} course minutes remain.
      </p>
    </Panel>

    <Panel padding="lg">
      <h2 class="text-xl font-semibold">Related records</h2>
      <div class="mt-3 flex flex-col gap-2">
        <Button
          href="/admin/section-courses/{placement.sectionCourseId}"
          variant="outline"
        >
          View section course
        </Button>
        <Button href="/admin/companies/{placement.companyId}" variant="outline">
          View company
        </Button>
      </div>
    </Panel>
  </div>
</div>
