<script lang="ts">
  import { accentCycle, accentRule, statusAccent } from "./accent.ts"
  import type { Accent } from "./accent.ts"
  import IconTile from "./icon-tile.svelte"
  import type { IconName } from "./icons.ts"
  import StatusDot from "./status-dot.svelte"
  import type { Tone } from "./tone.ts"

  interface SummaryItem {
    accent?: Accent
    icon?: IconName
    label: string
    tone?: Tone
    value: string
  }

  interface SummaryBandProps {
    items: SummaryItem[]
  }

  let { items }: SummaryBandProps = $props()

  const labelIcons: Record<string, IconName> = {
    "Account status": "badge-check",
    Accreditation: "award",
    "Active placements": "briefcase",
    Adviser: "user",
    "Approved time": "clock",
    "Audit events": "history",
    "Course requirement": "calendar",
    Courses: "book-open",
    "Decided cases": "check-square",
    "Decision date": "calendar",
    Email: "mail",
    "Employer confirmed": "badge-check",
    Members: "users",
    "Open cases": "folder",
    Placement: "building",
    Postings: "briefcase",
    Program: "book-open",
    Remaining: "clock",
    Reopened: "refresh",
    Role: "user",
    Section: "layers",
    "Section course": "book-open",
    Start: "calendar",
    Status: "badge-check",
    Students: "graduation-cap",
    Supervisor: "user",
    Term: "calendar",
    "Uploaded by": "user",
    "Year level": "layers",
  }

  const fallbackIcon: IconName = "circle-dot"

  const accentFor = (item: SummaryItem, index: number): Accent =>
    item.accent ??
    (item.tone ? statusAccent[item.tone] : (accentCycle[index % accentCycle.length] ?? "blue"))

  const iconFor = (item: SummaryItem): IconName =>
    item.icon ?? labelIcons[item.label] ?? fallbackIcon

  const columnsFor = (count: number) => {
    if (count >= 4) {
      return "sm:grid-cols-2 lg:grid-cols-4"
    }
    if (count === 3) {
      return "sm:grid-cols-3"
    }
    return "sm:grid-cols-2"
  }

  const columns = $derived(columnsFor(items.length))
</script>

<dl class="grid gap-3 {columns}">
  {#each items as item, index (item.label)}
    {@const accent = accentFor(item, index)}
    <div
      class="rounded-panel border border-lcc-line border-t-[3px] bg-lcc-paper p-4 sm:p-5 {accentRule[
        accent
      ]}"
    >
      <dt class="flex items-center gap-2.5">
        <IconTile name={iconFor(item)} {accent} size="sm" />
        <span
          class="text-[11px] font-semibold uppercase tracking-[0.08em] text-lcc-stone"
        >
          {item.label}
        </span>
      </dt>
      <dd class="mt-3 text-base font-semibold text-lcc-ink">
        {#if item.tone}
          <StatusDot label={item.value} tone={item.tone} />
        {:else}
          {item.value}
        {/if}
      </dd>
    </div>
  {/each}
</dl>
