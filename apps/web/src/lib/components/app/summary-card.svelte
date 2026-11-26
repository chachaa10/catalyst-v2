<script lang="ts">
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { cn } from "#lib/utils.js";
  import type { IconComponent, StatusTone } from "./types.js";

  let {
    label,
    value,
    hint,
    icon,
    href,
    tone = "neutral",
    class: className,
  }: {
    label: string;
    value: string | number;
    hint?: string;
    icon?: IconComponent;
    href?: string;
    tone?: StatusTone;
    class?: string;
  } = $props();

  const tiles: Record<StatusTone, string> = {
    active: "bg-primary-soft text-primary-ink",
    attention: "bg-attention-soft text-attention-ink",
    danger: "bg-danger-soft text-danger-ink",
    neutral: "bg-muted text-muted-foreground",
    success: "bg-success-soft text-success-ink",
    warning: "bg-warning-soft text-warning-ink",
  };

  const edges: Record<StatusTone, string> = {
    active: "hover:border-primary/40",
    attention: "border-attention/30 hover:border-attention/50",
    danger: "border-danger/30 hover:border-danger/50",
    neutral: "hover:border-primary/40",
    success: "hover:border-success/40",
    warning: "border-warning/30 hover:border-warning/50",
  };

  const rootClass = $derived(
    cn(
      "gap-2 rounded-xl border-border bg-card py-4",
      tone !== "neutral" && edges[tone],
      href &&
        "transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    )
  );
</script>

{#if href}
  <a {href} class={cn("block rounded-xl", className)}>
    <Card class={rootClass}>
      <CardHeader class="gap-2 px-4">
        <div class="flex items-start justify-between gap-2">
          <CardDescription>{label}</CardDescription>
          {#if icon}
            {@const Icon = icon}
            <span
              class={cn(
                "grid size-8 shrink-0 place-items-center rounded-lg",
                tiles[tone]
              )}
              aria-hidden="true"
            >
              <Icon class="size-4" />
            </span>
          {/if}
        </div>
        <CardTitle class="text-2xl font-semibold tabular-nums">{value}</CardTitle>
      </CardHeader>
      {#if hint}
        <CardContent class="px-4">
          <p class="text-[13px] leading-5 text-muted-foreground">{hint}</p>
        </CardContent>
      {/if}
    </Card>
  </a>
{:else}
  <Card class={cn(rootClass, className)}>
    <CardHeader class="gap-2 px-4">
      <div class="flex items-start justify-between gap-2">
        <CardDescription>{label}</CardDescription>
        {#if icon}
          {@const Icon = icon}
          <span
            class={cn(
              "grid size-8 shrink-0 place-items-center rounded-lg",
              tiles[tone]
            )}
            aria-hidden="true"
          >
            <Icon class="size-4" />
          </span>
        {/if}
      </div>
      <CardTitle class="text-2xl font-semibold tabular-nums">{value}</CardTitle>
    </CardHeader>
    {#if hint}
      <CardContent class="px-4">
        <p class="text-[13px] leading-5 text-muted-foreground">{hint}</p>
      </CardContent>
    {/if}
  </Card>
{/if}
