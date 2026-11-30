<script lang="ts">
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";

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

  /**
   * A confirmation is a decision, not a form. It holds a reason only when the
   * reason is the decision itself, such as an audited archive note.
   *
   * `onConfirm` may return `false` or `{ ok: false, error }`. The dialog then
   * stays open with the typed reason intact and shows the sentence it
   * received. The caller closes the dialog on success, or the dialog closes
   * itself when `onConfirm` reports no failure.
   */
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
    value = $bindable(""),
    error = "",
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
    /** The reason text. Bind it to keep the words when the dialog reopens. */
    value?: string;
    /** A failure sentence from the caller, shown inside the dialog. */
    error?: string;
    /** Return `false` or `{ ok: false, error }` to keep the dialog open. */
    onConfirm?: (reason: string) => unknown | Promise<unknown>;
    class?: string;
  } = $props();

  type ConfirmOutcome = boolean | { ok: boolean; error?: string } | undefined;

  let busy = $state(false);
  let localError = $state("");

  const requiresReason = $derived(reason === "required");
  const shownError = $derived(error || localError);
  const canConfirm = $derived((!requiresReason || value.trim().length > 0) && !busy);

  const confirm = async () => {
    if (requiresReason && value.trim().length === 0) {
      localError = "Enter a reason before you continue.";
      return;
    }
    if (busy) {
      return;
    }

    busy = true;
    localError = "";
    let outcome: ConfirmOutcome;
    try {
      outcome = (await onConfirm?.(value.trim())) as ConfirmOutcome;
    } catch {
      outcome = { ok: false, error: "The action did not run. Try again." };
    } finally {
      busy = false;
    }

    if (outcome === false) {
      localError = "The action did not run. Try again.";
      return;
    }
    if (typeof outcome === "object" && outcome !== null && outcome.ok === false) {
      localError = outcome.error ?? "The action did not run. Try again.";
      return;
    }

    open = false;
    value = "";
  };
</script>

<AlertDialog
  bind:open
  onOpenChange={(next) => {
    // Esc or an outside click must not throw away a reason while the action
    // is still running.
    if (!next && busy) {
      open = true;
    }
  }}
>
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
          bind:value
          placeholder={reasonPlaceholder}
          required={requiresReason}
          aria-invalid={requiresReason && value.trim().length === 0 ? "true" : undefined}
          aria-describedby={shownError ? "confirm-dialog-error" : undefined}
        />
        {#if requiresReason && value.trim().length === 0}
          <p class="text-[13px] text-muted-foreground" role="status">
            Enter a reason to continue.
          </p>
        {/if}
      </div>
    {/if}

    {#if shownError}
      <p
        class="flex items-start gap-2 text-sm font-medium text-danger-ink"
        id="confirm-dialog-error"
        role="alert"
      >
        <CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {shownError}
      </p>
    {/if}

    <AlertDialogFooter>
      <AlertDialogCancel disabled={busy}>{cancelLabel}</AlertDialogCancel>
      <AlertDialogAction
        class={danger ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
        disabled={!canConfirm}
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
