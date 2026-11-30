<script lang="ts">
  import X from "@lucide/svelte/icons/x";
  import { untrack } from "svelte";

  import { Button } from "#lib/components/ui/button/index.js";
  import { cn } from "#lib/utils.js";

  /**
   * Show Undo for 10 seconds by default. The bar can sit inside a form.
   */
  let {
    open = $bindable(false),
    message,
    undoLabel = "Undo",
    onUndo,
    onDismiss,
    seconds = 10,
    inline = false,
    class: className,
  }: {
    open?: boolean;
    message: string;
    undoLabel?: string;
    onUndo?: () => void | Promise<void>;
    onDismiss?: () => void;
    seconds?: number;
    inline?: boolean;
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
      "flex items-center gap-3 rounded-lg border border-border bg-card",
      inline
        ? "flex-wrap px-3 py-2"
        : "fixed inset-x-4 bottom-4 z-50 mx-auto max-w-xl px-4 py-3 shadow-lg",
      className
    )}
  >
    <p class="min-w-0 flex-1 wrap-anywhere text-sm text-foreground">{message}</p>
    <Button
      variant="secondary"
      size={inline ? "default" : "sm"}
      type="button"
      class={inline ? "min-h-11" : undefined}
      onclick={() => void onUndo?.()}
    >
      {undoLabel}
    </Button>
    <Button
      variant="ghost"
      size="icon"
      type="button"
      class={inline ? "min-h-11 min-w-11" : undefined}
      aria-label="Dismiss"
      title="Dismiss"
      onclick={() => {
        open = false;
        onDismiss?.();
      }}
    >
      <X class="size-4" />
    </Button>
  </div>
{/if}
