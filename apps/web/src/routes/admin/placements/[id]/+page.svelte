<!-- Detail. -->
<script lang="ts">
  // Data ready.
  interface EvaluationSummary {
    id: string
    evaluatorRole: string
    status: string
  }
  // Totals set.
  interface Totals {
    approvedMinutes: number
    courseMinutes: number
  }
  // Placement set.
  interface PlacementDetail {
    id: string
    studentCode: string
    companyName: string
    status: string
    completionStatus: string
    evaluations: EvaluationSummary[]
    totals: Totals
  }
  // Props set.
  interface Props {
    data: {
      placement: PlacementDetail
    }
  }
  // Data loaded.
  const { data }: Props = $props()
</script>

<!-- Page. -->
<h1 class="text-xl font-bold">{data.placement.studentCode}</h1>

<!-- Meta. -->
<p class="mt-2 text-sm">{data.placement.companyName}</p>

<!-- Status. -->
<p class="mt-2 text-sm">
  <span aria-hidden="true">●</span>

  {data.placement.status}
</p>

<!-- Completion. -->
<p class="mt-2 text-sm">Completion: {data.placement.completionStatus}</p>

<!-- Hours. -->
<p class="mt-2 text-sm">
  Hours: {data.placement.totals.approvedMinutes} /
  {data.placement.totals.courseMinutes}
</p>

<!-- Evaluations. -->
<h2 class="mt-6 font-bold">Evaluations</h2>

<ul class="mt-2 text-sm">
  {#each data.placement.evaluations as evaluation (evaluation.id)}
    <!-- Row. -->
    <li class="border-t border-lcc-line py-2">
      {evaluation.evaluatorRole} · {evaluation.status}

      {#if evaluation.status === "submitted"}
        <!-- Reopen form. -->
        <form method="post" action="?/reopenEval" class="mt-2 flex gap-2">
          <input type="hidden" name="evaluationId" value={evaluation.id} />

          <input
            name="reason"
            placeholder="Reason"
            aria-label="Reason"
            class="h-12 border border-lcc-line bg-lcc-paper px-3"
          />

          <button
            type="submit"
            class="h-12 bg-lcc-cobalt px-3 text-white"
          >
            Reopen
          </button>
        </form>
      {/if}
    </li>
  {/each}
</ul>

<!-- End. -->
<h2 class="mt-6 font-bold">End placement</h2>

<form method="post" action="?/end" class="mt-2 max-w-md">
  <label for="end-reason" class="block text-sm">Reason</label>

  <input
    id="end-reason"
    name="reason"
    class="mt-1 h-12 w-full border border-lcc-line bg-lcc-paper px-3"
  />

  <!-- Submit. -->
  <button type="submit" class="mt-4 h-12 bg-lcc-terracotta px-4 text-white">
    End placement
  </button>
</form>

<!-- Override. -->
<h2 class="mt-6 font-bold">Override completion</h2>

<form method="post" action="?/override" class="mt-2 max-w-md">
  <label for="override-reason" class="block text-sm">Reason</label>

  <input
    id="override-reason"
    name="reason"
    class="mt-1 h-12 w-full border border-lcc-line bg-lcc-paper px-3"
  />

  <!-- Submit. -->
  <button type="submit" class="mt-4 h-12 bg-lcc-cobalt px-4 text-white">
    Override completion
  </button>
</form>
