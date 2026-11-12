<script lang="ts">
  import type { Snippet } from "svelte"

  type Padding = "none" | "sm" | "md" | "lg"

  interface PanelProps {
    children: Snippet
    padding?: Padding
    dashed?: boolean
    raised?: boolean
    class?: string
  }

  let {
    children,
    padding = "md",
    dashed = false,
    raised = false,
    class: className = "",
  }: PanelProps = $props()

  const paddingClass: Record<Padding, string> = {
    lg: "p-6 sm:p-8",
    md: "p-5 sm:p-6",
    none: "",
    sm: "p-4",
  }
</script>

<div
  class="rounded-panel border bg-lcc-paper {dashed
    ? 'border-dashed'
    : ''} border-lcc-line {paddingClass[padding]} {raised
    ? 'shadow-lcc-panel'
    : ''} {className}"
>
  {@render children()}
</div>
