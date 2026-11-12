<script lang="ts">
  import { Card } from "#lib/components/ui/card/index.js"

  import { panelPaddingClass } from "./models.js"
  import type { PanelProps } from "./models.js"

  let {
    children,
    padding = "md",
    dashed = false,
    raised = false,
    class: className = "",
  }: PanelProps = $props()
</script>

<Card
  class="rounded-panel border bg-lcc-paper {dashed ? 'border-dashed' : ''} border-lcc-line {panelPaddingClass[padding]} {raised ? 'shadow-lcc-panel' : ''} {className}"
>
  {@render children()}
</Card>
