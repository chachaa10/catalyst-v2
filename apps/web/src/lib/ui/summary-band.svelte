<script lang="ts">
  import { Card } from "#lib/components/ui/card/index.js"

  import IconTile from "./icon-tile.svelte"

  import StatusDot from "./status-dot.svelte"

  import { summaryAccentFor, summaryColumnsFor, summaryIconFor } from "./models.js"
  import type { SummaryBandProps } from "./models.js"

  let { items }: SummaryBandProps = $props()

  const columns = $derived(summaryColumnsFor(items.length))
</script>

<div class="grid gap-3 {columns}">
  {#each items as item, index (item.label)}
    {@const accent = summaryAccentFor(item, index)}

    <Card class="p-4">
      <div class="flex items-start gap-3">
        <IconTile name={summaryIconFor(item)} {accent} size="sm" />

        <div class="min-w-0 flex-1">
          <p
            class="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            {item.label}
          </p>

          <p class="mt-0.5 text-lg font-semibold text-foreground">{item.value}</p>

          {#if item.tone}
            <div class="mt-2">
              <StatusDot label={item.value} tone={item.tone} />
            </div>
          {/if}
        </div>
      </div>
    </Card>
  {/each}
</div>
