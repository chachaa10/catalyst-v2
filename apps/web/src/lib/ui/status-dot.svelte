<script lang="ts">
  import { Badge } from "#lib/components/ui/badge/index.js"

  import { statusDotTones } from "./models.js"
  import type { StatusDotProps } from "./models.js"

  let { label, tone = "active", class: className = "" }: StatusDotProps = $props()
</script>

<Badge variant="secondary" class="gap-1.5 {statusDotTones[tone]} {className}">
  <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>

  {label}
</Badge>
