<script lang="ts">
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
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
    href,
    label,
    description,
    icon,
    class: className,
  }: {
    href: string;
    label: string;
    description: string;
    icon?: IconComponent;
    class?: string;
  } = $props();
</script>

<a
  {href}
  class={cn(
    "group block rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
    className
  )}
>
  <Card
    class="h-full gap-3 border-border bg-card py-4 transition-colors group-hover:border-primary/40"
  >
    <CardHeader class="gap-2 px-4">
      <div class="flex items-start justify-between gap-3">
        {#if icon}
          {@const Icon = icon}
          <span
            class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary"
          >
            <Icon class="size-4" aria-hidden="true" />
          </span>
        {/if}
        <ArrowRightIcon
          class="mt-1 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
          aria-hidden="true"
        />
      </div>
      <CardTitle class="text-base font-semibold">{label}</CardTitle>
    </CardHeader>
    <CardContent class="px-4">
      <CardDescription class="text-[15px] leading-6">{description}</CardDescription>
    </CardContent>
  </Card>
</a>
