<script lang="ts">
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import { z } from "zod";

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
    value?: string;
    error?: string;
    onConfirm?: (reason: string) =>
      | ConfirmOutcome
      | Promise<ConfirmOutcome>
      | Promise<void>;
    class?: string;
  } = $props();

  type ConfirmOutcome =
    | boolean
    | { ok: boolean; error?: string | undefined }
    | undefined;

  const confirmOutcomeSchema = z.union([
    z.boolean(),
    z.undefined(),
    z.object({
      error: z.string().optional().catch(undefined),
      ok: z.boolean(),
    }),
  ]);

  const outcomeOf = (cause: unknown) => {
    const outcome = confirmOutcomeSchema.safeParse(cause);

    if (!outcome.success) {
      return;
    }

    return outcome.data;
  };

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
      const answer = await onConfirm?.(value.trim());
      outcome = outcomeOf(answer);
    } catch {
      outcome = { ok: false, error: "The action did not run. Try again." };
    } finally {
      busy = false;
    }

    if (outcome === false) {
      localError = "The action did not run. Try again.";

      return;
    }

    if (outcome instanceof Object && "ok" in outcome && outcome.ok === false) {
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
