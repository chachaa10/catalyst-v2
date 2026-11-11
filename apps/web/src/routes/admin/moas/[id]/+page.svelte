<!-- Detail. -->
<script lang="ts">
  // Data ready.
  interface MoaDetail {
    id: string
    companyName: string
    status: string
    rejectionReason: string | null
  }
  // Props set.
  interface Props {
    data: {
      moa: MoaDetail
    }
  }
  // Data loaded.
  const { data }: Props = $props()
</script>

<!-- Page. -->
<h1 class="text-xl font-bold">{data.moa.companyName}</h1>

<!-- Status. -->
<p class="mt-2 text-sm">
  <span aria-hidden="true">●</span>

  {data.moa.status}
</p>

{#if data.moa.rejectionReason}
  <!-- Rejection. -->
  <p class="mt-2 text-sm">Rejection: {data.moa.rejectionReason}</p>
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
