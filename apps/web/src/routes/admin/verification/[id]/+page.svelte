<!-- Detail. -->
<script lang="ts">
  // Data ready.
  interface CaseDetail {
    id: string
    companyName: string
    programCode: string
    termCode: string
    status: string
    decisionReason: string | null
  }
  // Props set.
  interface Props {
    data: {
      caseRow: CaseDetail
    }
  }
  // Data loaded.
  const { data }: Props = $props()
</script>

<!-- Page. -->
<h1 class="text-xl font-bold">{data.caseRow.companyName}</h1>

<!-- Meta. -->
<p class="mt-2 text-sm">
  {data.caseRow.programCode} · {data.caseRow.termCode}
</p>

<!-- Status. -->
<p class="mt-2 text-sm">
  <span aria-hidden="true">●</span>

  {data.caseRow.status}
</p>

{#if data.caseRow.decisionReason}
  <!-- Reason. -->
  <p class="mt-2 text-sm">Decision: {data.caseRow.decisionReason}</p>
{/if}

{#if data.caseRow.status === "rejected"}
  <!-- Reopen. -->
  <form method="post" action="?/reopen" class="mt-6 max-w-md">
    <div>
      <label for="reason" class="block text-sm">Reason</label>

      <input
        id="reason"
        name="reason"
        class="mt-1 h-12 w-full border border-lcc-line bg-lcc-paper px-3"
      />
    </div>

    <!-- Submit. -->
    <button type="submit" class="mt-4 h-12 bg-lcc-cobalt px-4 text-white">
      Reopen case
    </button>
  </form>
{/if}
