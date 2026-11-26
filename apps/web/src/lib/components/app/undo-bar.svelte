<script lang="ts">
  import X from "@lucide/svelte/icons/x";
  import { untrack } from "svelte";

  import { Button } from "#lib/components/ui/button/index.js";
  import { cn } from "#lib/utils.js";

  /**
   * The undo bar sits at the bottom of the screen for 10 seconds.
   * The holiday add and the holiday remove use it (ADM-AF-011, ADM-AF-012).
   */
  let {
    open = $bindable(false),
    message,
    undoLabel = "Undo",
    onUndo,
    onDismiss,
    seconds = 10,
    class: className,
  }: {
    open?: boolean;
    message: string;
    undoLabel?: string;
    onUndo?: () => void | Promise<void>;
    onDismiss?: () => void;
    seconds?: number;
    class?: string;
  } = $props();

  let remaining = $state(0);

  $effect(() => {
    const limit = untrack(() => seconds);
    if (!open) {
      remaining = limit;
      return;
    }

    remaining = limit;
    const timer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timer);
        open = false;
        onDismiss?.();
      }
    }, 1000);

    return () => clearInterval(timer);
  });
</script>

{#if open}
  <div
    role="status"
    aria-live="polite"
    class={cn(
      "fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-xl items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-lg",
      className
    )}
  >
    <p class="min-w-0 flex-1 text-sm text-foreground">{message}</p>
    <Button variant="secondary" size="sm" onclick={() => void onUndo?.()}>
      {undoLabel}
    </Button>
    <Button
      variant="ghost"
      size="icon"
      aria-label="Dismiss"
      onclick={() => {
        open = false;
        onDismiss?.();
      }}
    >
      <X class="size-4" />
    </Button>
  </div>
{/if}
