<script lang="ts">
  import { Badge } from "#lib/components/ui/badge/index.js";
  import { cn } from "#lib/utils.js";
  import type { IconComponent, StatusTone } from "./types.js";

  let {
    label,
    tone = "neutral",
    icon,
    class: className,
  }: {
    label: string;
    tone?: StatusTone;
    icon?: IconComponent;
    class?: string;
  } = $props();

  const tones: Record<StatusTone, string> = {
    active: "bg-lcc-blue-soft text-lcc-cobalt-deep",
    attention: "bg-attention-soft text-attention",
    danger: "bg-lcc-red-soft text-lcc-error",
    neutral: "bg-lcc-stone-soft text-lcc-stone",
    success: "bg-lcc-moss-soft text-lcc-moss",
    warning: "bg-lcc-amber-soft text-lcc-amber",
  };
</script>

<Badge
  variant="secondary"
  class={cn("h-6 gap-1.5 px-2 font-medium", tones[tone], className)}
>
  {#if icon}
    {@const Icon = icon}
    <Icon class="size-3.5" aria-hidden="true" />
  {/if}
  {label}
</Badge>
