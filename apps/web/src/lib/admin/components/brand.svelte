<script lang="ts">
  interface BrandProps {
    onNavigate?: () => void
  }

  let { onNavigate }: BrandProps = $props()
</script>

<a
  href="/admin"
  onclick={onNavigate}
  class="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lcc-cobalt"
>
  <span
    class="grid size-9 shrink-0 place-items-center rounded-full bg-lcc-cobalt text-[9px] font-bold tracking-[0.02em] text-white"
    aria-hidden="true"
  >
    LCC
  </span>
  <span class="min-w-0">
    <span class="flex items-center gap-1.5">
      <span
        class="block truncate text-sm font-bold tracking-[0.08em] text-lcc-ink"
      >
        CATALYST
      </span>
      <span
        class="rounded-full bg-lcc-amber-soft px-1.5 py-0.5 text-[9px] font-bold tracking-[0.08em] text-lcc-amber"
      >
        OJT
      </span>
    </span>
    <span class="block truncate text-[11px] text-lcc-stone">
      Admin workspace
    </span>
  </span>
</a>
