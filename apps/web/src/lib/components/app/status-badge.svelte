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
    active: "bg-primary-soft text-primary-ink ring-primary/20",
    attention: "bg-attention-soft text-attention-ink ring-attention/30",
    danger: "bg-danger-soft text-danger-ink ring-danger/25",
    neutral: "bg-muted text-muted-foreground ring-border",
    success: "bg-success-soft text-success-ink ring-success/25",
    warning: "bg-warning-soft text-warning-ink ring-warning/25",
  };

  const dots: Record<StatusTone, string> = {
    active: "bg-primary",
    attention: "bg-attention",
    danger: "bg-danger",
    neutral: "bg-muted-foreground/60",
    success: "bg-success",
    warning: "bg-warning",
  };
</script>

<Badge
  variant="secondary"
  class={cn(
    "h-6 gap-1.5 px-2 text-[13px] font-medium ring-1 ring-inset",
    tones[tone],
    className
  )}
>
  {#if icon}
    {@const Icon = icon}
    <Icon class="size-4" aria-hidden="true" />
  {:else}
    <span
      class={cn("size-1.5 shrink-0 rounded-full", dots[tone])}
      aria-hidden="true"
    ></span>
  {/if}
  {label}
</Badge>
