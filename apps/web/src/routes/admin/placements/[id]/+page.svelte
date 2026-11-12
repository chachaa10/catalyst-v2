<script lang="ts">
  import {
    formatDate,
    formatMinutes,
    formatStatus,
    statusTone,
  } from "#lib/admin/format.ts"
  import Button from "#lib/ui/button.svelte"
  import { inputClass, textareaClass } from "#lib/ui/controls.ts"
  import EmptyState from "#lib/ui/empty-state.svelte"
  import Notice from "#lib/ui/notice.svelte"
  import PageHeader from "#lib/ui/page-header.svelte"
  import Panel from "#lib/ui/panel.svelte"
  import StatusDot from "#lib/ui/status-dot.svelte"
  import SummaryBand from "#lib/ui/summary-band.svelte"
  import type { PageProps } from "./$types"

  let { data, form }: PageProps = $props()

  const placement = $derived(data.placement)

  const actionMessage = $derived(
    form && "message" in form && typeof form.message === "string"
      ? form.message
      : null
  )
  const actionSuccess = $derived(
    Boolean(form && "success" in form && form.success)
  )

  const employerSubmitted = $derived(
    placement.evaluations.some(
      (evaluation) =>
        evaluation.evaluatorRole === "employer" &&
        evaluation.status === "submitted"
    )
  )

  const remainingMinutes = $derived(
    Math.max(0, placement.totals.courseMinutes - placement.totals.approvedMinutes)
  )
</script>

<div class="space-y-8">
  <PageHeader
    icon="building"
    accent="amber"
    title={placement.companyName}
    description={`Student ${placement.studentCode} / ${formatStatus(placement.status)}`}
  >
    <Button href="/admin/placements" variant="secondary">Back to placements</Button>
  </PageHeader>

  <SummaryBand
    items={[
      { label: "Approved time", value: formatMinutes(placement.totals.approvedMinutes) },
      { label: "Course requirement", value: formatMinutes(placement.totals.courseMinutes) },
      { label: "Remaining", value: formatMinutes(remainingMinutes) },
      { label: "Completion", tone: statusTone(placement.completionStatus), value: formatStatus(placement.completionStatus) },
    ]}
  />

  {#if actionSuccess}
    <Notice tone="success">The placement record is updated.</Notice>
  {/if}
  {#if actionMessage}
    <Notice tone="error">{actionMessage}</Notice>
  {/if}

  <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div class="space-y-6">
      <Panel>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Placement</h2>
          <StatusDot label={formatStatus(placement.status)} tone={statusTone(placement.status)} />
        </div>
        <dl class="mt-4 divide-y divide-lcc-line">
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Company</dt>
            <dd class="text-right font-medium">{placement.companyName}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Supervisor</dt>
            <dd class="text-right font-medium">{placement.supervisorName ?? "Not recorded"}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Adviser</dt>
            <dd class="text-right font-medium">{placement.adviserName}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Start</dt>
            <dd class="text-right font-medium">{formatDate(placement.startsAt)}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">End</dt>
            <dd class="text-right font-medium">{formatDate(placement.endsAt)}</dd>
          </div>
          <div class="flex justify-between gap-4 py-3 text-sm">
            <dt class="text-lcc-stone">Employer confirmed</dt>
            <dd class="text-right font-medium">{placement.employerConfirmed ? "Yes" : "No"}</dd>
          </div>
        </dl>
      </Panel>

      <Panel padding="none">
        <div class="border-b border-lcc-line px-5 py-4">
          <h2 class="text-xl font-semibold tracking-[-0.01em]">Evaluations</h2>
        </div>
        {#if placement.evaluations.length === 0}
          <div class="p-5">
            <EmptyState
              title="No evaluations yet"
              description="Evaluations appear here after the adviser or employer submits one."
            />
          </div>
        {:else}
          <ul class="divide-y divide-lcc-line">
            {#each placement.evaluations as evaluation (evaluation.id)}
              <li class="space-y-4 p-5">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p class="text-sm font-semibold capitalize">{evaluation.evaluatorRole}</p>
                    <p class="mt-0.5 font-mono text-xs text-lcc-stone">{evaluation.id}</p>
                  </div>
                  <StatusDot label={formatStatus(evaluation.status)} tone={statusTone(evaluation.status)} />
                </div>
                {#if evaluation.status === "submitted"}
                  <form method="post" action="?/reopenEval" class="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="evaluationId" value={evaluation.id} />
                    <label class="min-w-48 flex-1">
                      <span class="text-sm font-semibold">Reason to reopen</span>
                      <input class={`${inputClass} mt-2`} name="reason" maxlength="500" required />
                    </label>
                    <Button type="submit" variant="secondary" size="sm">Reopen</Button>
                  </form>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </Panel>
    </div>

    <aside class="space-y-6">
      <Panel class="space-y-6">
        <h2 class="text-base font-semibold">Actions</h2>

        {#if placement.status === "active"}
          <form method="post" action="?/end" class="space-y-4 border-b border-lcc-line pb-6">
            <div>
              <h3 class="text-sm font-semibold">End placement</h3>
              <p class="mt-1 text-xs leading-5 text-lcc-stone">
                This closes the placement before the end date.
              </p>
            </div>
            <label class="block">
              <span class="text-sm font-semibold">Reason</span>
              <textarea class={`${textareaClass} mt-2`} name="reason" rows="3" maxlength="500" required></textarea>
            </label>
            <Button type="submit" variant="danger" size="sm">End placement</Button>
          </form>
        {/if}

        {#if employerSubmitted}
          <form method="post" action="?/override" class="space-y-4">
            <div>
              <h3 class="text-sm font-semibold">Override completion</h3>
              <p class="mt-1 text-xs leading-5 text-lcc-stone">
                An employer evaluation is submitted. The override marks completion for this placement.
              </p>
            </div>
            <label class="block">
              <span class="text-sm font-semibold">Reason</span>
              <textarea class={`${textareaClass} mt-2`} name="reason" rows="3" maxlength="500" required></textarea>
            </label>
            <Button type="submit" size="sm">Override completion</Button>
          </form>
        {/if}

        {#if placement.status !== "active" && !employerSubmitted}
          <p class="text-sm leading-6 text-lcc-stone">
            No action is available for this placement.
          </p>
        {/if}
      </Panel>

      <Panel>
        <h2 class="text-base font-semibold">Related records</h2>
        <div class="mt-4 space-y-3">
          <a
            class="block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
            href={`/admin/section-courses/${placement.sectionCourseId}`}
          >
            Open section course
          </a>
          <a
            class="block text-sm font-semibold text-lcc-cobalt-deep underline-offset-4 hover:underline"
            href={`/admin/companies/${placement.companyId}`}
          >
            Open company
          </a>
        </div>
      </Panel>
    </aside>
  </div>
</div>
