<script lang="ts">
  let { onNavigate }: { onNavigate?: () => void } = $props()
</script>

<a
  href="/admin"
  onclick={onNavigate}
  class="flex min-w-0 items-center gap-3 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
>
  <span
    class="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground"
    aria-hidden="true"
  >
    LCC
  </span>
  <span class="min-w-0">
    <span class="flex items-center gap-1.5">
      <span class="block truncate text-sm font-bold tracking-[0.08em]">CATALYST</span>
      <span
        class="rounded-full bg-secondary px-1.5 py-0.5 text-[9px] font-bold tracking-[0.08em] text-secondary-foreground"
      >
        OJT
      </span>
    </span>
    <span class="block truncate text-[11px] text-muted-foreground">Admin workspace</span>
  </span>
</a>
