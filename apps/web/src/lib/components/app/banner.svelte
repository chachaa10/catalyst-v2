<script lang="ts">
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import InfoIcon from "@lucide/svelte/icons/info";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import XIcon from "@lucide/svelte/icons/x";
  import type { Snippet } from "svelte";

  import { Alert, AlertAction, AlertDescription, AlertTitle } from "#lib/components/ui/alert/index.js";
  import { cn } from "#lib/utils.js";
  import type { BannerTone } from "./types.js";

  let {
    tone = "info",
    title,
    description,
    action,
    dismissible = false,
    onDismiss,
    open = $bindable(true),
    class: className,
  }: {
    tone?: BannerTone;
    title?: string;
    description: string;
    action?: Snippet;
    dismissible?: boolean;
    onDismiss?: () => void;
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

  const dismiss = () => {
    open = false;
    onDismiss?.();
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

    {#if dismissible}
      <AlertAction>
        <button
          type="button"
          class="grid size-8 place-items-center rounded-md transition-colors hover:bg-black/5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none dark:hover:bg-white/10"
          aria-label="Dismiss"
          title="Dismiss"
          onclick={dismiss}
        >
          <XIcon class="size-4" aria-hidden="true" />
        </button>
      </AlertAction>
    {/if}
  </Alert>
{/if}
