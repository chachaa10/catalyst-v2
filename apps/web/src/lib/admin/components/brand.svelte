<script lang="ts">
  let {
    onNavigate,
    compact = false,
  }: { onNavigate?: () => void; compact?: boolean } = $props()
</script>

<a
  href="/admin"
  onclick={onNavigate}
  class="flex min-h-11 min-w-0 items-center gap-3 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
  class:gap-2={compact}
>
  <span
    class="grid shrink-0 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground"
    class:size-8={compact}
    class:size-9={!compact}
    aria-hidden="true"
  >
    LCC
  </span>
  <span class="min-w-0">
    <span class="flex items-center gap-1.5">
      <span class="block truncate text-sm font-bold tracking-[0.08em]">CATALYST</span>
      <span
        class="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-bold tracking-[0.08em] text-secondary-foreground"
      >
        OJT
      </span>
    </span>
    {#if !compact}
      <span class="block truncate text-[13px] text-muted-foreground">Admin workspace</span>
    {/if}
  </span>
</a>
