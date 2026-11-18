<script lang="ts">
  import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
  } from "#lib/components/ui/alert-dialog/index.js";
  import { Spinner } from "#lib/components/ui/spinner/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { cn } from "#lib/utils.js";

  let {
    open = $bindable(false),
    title,
    description,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    danger = false,
    reason = "none",
    reasonLabel = "Reason",
    reasonPlaceholder = "Enter the reason.",
    onConfirm,
    class: className,
  }: {
    open?: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    reason?: "none" | "optional" | "required";
    reasonLabel?: string;
    reasonPlaceholder?: string;
    onConfirm?: (reason: string) => void | Promise<void>;
    class?: string;
  } = $props();

  let reasonValue = $state("");
  let busy = $state(false);

  const requiresReason = $derived(reason === "required");
  const canConfirm = $derived(!requiresReason || reasonValue.trim().length > 0);

  const confirm = async () => {
    if (!canConfirm || busy) {
      return;
    }

    busy = true;
    try {
      await onConfirm?.(reasonValue.trim());
      open = false;
      reasonValue = "";
    } finally {
      busy = false;
    }
  };
</script>

<AlertDialog bind:open onOpenChange={(next) => { if (!next) { reasonValue = ""; } }}>
  <AlertDialogContent class={cn("sm:max-w-[560px]", className)}>
    <AlertDialogHeader>
      <AlertDialogTitle>{title}</AlertDialogTitle>
      <AlertDialogDescription>{description}</AlertDialogDescription>
    </AlertDialogHeader>

    {#if reason !== "none"}
      <div class="grid gap-1.5">
        <label for="confirm-dialog-reason" class="text-sm font-semibold text-foreground">
          {reasonLabel}
        </label>
        <Textarea
          id="confirm-dialog-reason"
          bind:value={reasonValue}
          placeholder={reasonPlaceholder}
          required={requiresReason}
          aria-invalid={requiresReason && !canConfirm ? "true" : undefined}
        />
        {#if requiresReason && !canConfirm}
          <p class="text-[13px] text-muted-foreground" role="status">
            Enter a reason to continue.
          </p>
        {/if}
      </div>
    {/if}

    <AlertDialogFooter>
      <AlertDialogCancel disabled={busy}>{cancelLabel}</AlertDialogCancel>
      <AlertDialogAction
        class={danger ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
        disabled={!canConfirm || busy}
        onclick={(event) => {
          event.preventDefault();
          void confirm();
        }}
      >
        {#if busy}
          <Spinner class="mr-1 size-4" aria-hidden="true" />
        {/if}
        {confirmLabel}
      </AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
