<script lang="ts">
  import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
  } from "#lib/components/ui/card/index.js";
  import { cn } from "#lib/utils.js";
  import type { IconComponent } from "./types.js";

  let {
    label,
    value,
    hint,
    icon,
    href,
    class: className,
  }: {
    label: string;
    value: string | number;
    hint?: string;
    icon?: IconComponent;
    href?: string;
    class?: string;
  } = $props();

  const rootClass = $derived(
    cn(
      "gap-2 rounded-xl border-border bg-card py-4",
      href && "transition-colors hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
      className
    )
  );
</script>

{#if href}
  <a {href} class="block rounded-xl">
    <Card class={rootClass}>
      <CardHeader class="gap-2 px-4">
        <div class="flex items-center justify-between gap-2">
          <CardDescription>{label}</CardDescription>
          {#if icon}
            {@const Icon = icon}
            <Icon class="size-4 text-muted-foreground" aria-hidden="true" />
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
  <Card class={rootClass}>
    <CardHeader class="gap-2 px-4">
      <div class="flex items-center justify-between gap-2">
        <CardDescription>{label}</CardDescription>
        {#if icon}
          {@const Icon = icon}
          <Icon class="size-4 text-muted-foreground" aria-hidden="true" />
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
