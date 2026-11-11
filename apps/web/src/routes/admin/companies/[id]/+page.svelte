<!-- Detail. -->
<script lang="ts">
  // Data ready.
  interface CompanyDetail {
    id: string
    name: string
    status: string
    rejectionReason: string | null
    suspensionReason: string | null
  }
  // Props set.
  interface Props {
    data: { company: CompanyDetail }
  }
  // Data loaded.
  const { data }: Props = $props()
</script>

<!-- Page. -->
<h1 class="text-xl font-bold">{data.company.name}</h1>

<!-- Status. -->
<p class="mt-2 text-sm">
  <span aria-hidden="true">●</span>

  {data.company.status}
</p>

{#if data.company.rejectionReason}
  <!-- Rejection. -->
  <p class="mt-2 text-sm">Rejection: {data.company.rejectionReason}</p>
{/if}

{#if data.company.suspensionReason}
  <!-- Suspension. -->
  <p class="mt-2 text-sm">Suspension: {data.company.suspensionReason}</p>
{/if}

<!-- Decide. -->
<form method="post" action="?/decide" class="mt-6 max-w-md">
  <div>
    <label for="decision" class="block text-sm">Decision</label>

    <select
      id="decision"
      name="decision"
      class="mt-1 h-12 w-full border border-lcc-line bg-lcc-paper px-3"
    >
      <option value="approve">Approve</option>

      <option value="reject">Reject</option>

      <option value="suspend">Suspend</option>

      <option value="reinstate">Reinstate</option>
    </select>
  </div>

  <!-- Reason. -->
  <div class="mt-4">
    <label for="reason" class="block text-sm">Reason</label>

    <input
      id="reason"
      name="reason"
      class="mt-1 h-12 w-full border border-lcc-line bg-lcc-paper px-3"
    />
  </div>

  <!-- Submit. -->
  <button type="submit" class="mt-4 h-12 bg-lcc-cobalt px-4 text-white">
    Save decision
  </button>
</form>
