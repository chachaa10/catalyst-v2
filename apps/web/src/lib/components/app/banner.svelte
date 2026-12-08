<script lang="ts">
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import InfoIcon from "@lucide/svelte/icons/info";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import type { Snippet } from "svelte";

  import { Alert, AlertDescription, AlertTitle } from "#lib/components/ui/alert/index.js";
  import { cn } from "#lib/utils.js";
  import type { BannerTone } from "./types.js";

  let {
    tone = "info",
    title,
    description,
    action,
    open = $bindable(true),
    class: className,
  }: {
    tone?: BannerTone;
    title?: string;
    description: string;
    action?: Snippet;
    open?: boolean;
    class?: string;
  } = $props();

  const icons = {
    error: CircleAlertIcon,
    info: InfoIcon,
    success: CircleCheckIcon,
    warning: TriangleAlertIcon,
  };

  const tones: Record<BannerTone, string> = {
    error:
      "border-danger/30 bg-danger-soft text-danger-ink [&_[data-slot=alert-title]]:text-danger-ink",
    info: "border-primary/25 bg-primary-soft text-primary-ink [&_[data-slot=alert-title]]:text-primary-ink",
    success:
      "border-success/25 bg-success-soft text-success-ink [&_[data-slot=alert-title]]:text-success-ink",
    warning:
      "border-warning/30 bg-warning-soft text-warning-ink [&_[data-slot=alert-title]]:text-warning-ink",
  };
</script>

{#if open}
  {@const Icon = icons[tone]}
  <Alert
    class={cn("items-start px-3 py-2.5", tones[tone], className)}
    role={tone === "error" ? "alert" : "status"}
  >
    <Icon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    <div class="grid gap-0.5">
      {#if title}
        <AlertTitle>{title}</AlertTitle>
      {/if}
      <AlertDescription class="text-current">
        {description}
      </AlertDescription>
      {#if action}
        <div class="mt-2 flex flex-wrap items-center gap-2">
          {@render action()}
        </div>
      {/if}
    </div>
  </Alert>
{/if}
