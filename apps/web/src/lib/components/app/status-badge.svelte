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
    active: "bg-primary-soft text-primary",
    attention: "bg-attention-soft text-attention",
    danger: "bg-danger/10 text-danger",
    neutral: "bg-muted text-muted-foreground",
    success: "bg-success/10 text-success",
    warning: "bg-warning/10 text-warning",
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
