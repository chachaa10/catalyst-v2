<script lang="ts">
	import { enhance } from "$app/forms";
	import type { ActionResult, SubmitFunction } from "$app/forms";
	import type { Snippet } from "svelte";

	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import type { ButtonSize, ButtonVariant } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	type EnhanceResult = Parameters<
		Exclude<Awaited<ReturnType<SubmitFunction>>, void>
	>[0];

	type DialogActionResult = ActionResult<
		Record<string, unknown> | undefined,
		Record<string, unknown> | undefined
	>;

	interface Props {
		action?: string | undefined;
		cancelLabel?: string;
		children?: Snippet | undefined;
		description: string;
		error?: string | undefined;
		fields?: Record<string, string>;
		label?: string | undefined;
		novalidate?: boolean;
		onConfirm?: (() => void | Promise<void>) | undefined;
		onOpenChange?: ((open: boolean) => void) | undefined;
		onResult?: ((context: {
			close: () => void;
			result: DialogActionResult;
			update: EnhanceResult["update"];
		}) => void | Promise<void>) | undefined;
		onSubmit?: (() => void) | undefined;
		open?: boolean;
		pendingLabel?: string;
		pendingSpinner?: boolean;
		pendingSpinnerLabel?: string;
		reasonLabel?: string | undefined;
		reasonName?: string;
		reasonPlaceholder?: string;
		reasonRequired?: boolean;
		submitDisabled?: boolean;
		submitIcon?: Snippet | undefined;
		submitLabel: string;
		title: string;
		triggerAriaLabel?: string | undefined;
		triggerClass?: string | undefined;
		triggerDisabled?: boolean;
		triggerIcon?: Snippet | undefined;
		triggerSize?: ButtonSize | undefined;
		triggerVariant?: ButtonVariant | undefined;
		variant?: "default" | "destructive";
	}

	let {
		action,
		cancelLabel = "Cancel",
		children,
		description,
		error,
		fields = {},
		label,
		novalidate = true,
		onConfirm,
		onOpenChange,
		onResult,
		onSubmit,
		open = $bindable(false),
		pendingLabel = "Submitting…",
		pendingSpinner = false,
		pendingSpinnerLabel,
		reasonLabel,
		reasonName = "reason",
		reasonPlaceholder,
		reasonRequired = false,
		submitDisabled = false,
		submitIcon,
		submitLabel,
		title,
		triggerAriaLabel,
		triggerClass,
		triggerDisabled = false,
		triggerIcon,
		triggerSize,
		triggerVariant,
		variant = "default",
	}: Props = $props();

	let busy = $state(false);
	let localError = $state<string | undefined>(undefined);

	const reasonId = $props.id();
	const resolvedError = $derived(error ?? localError);

	const reasonText = $derived(
		reasonLabel
			? `${reasonLabel}${reasonRequired || reasonLabel.includes("(optional)") ? "" : " (optional)"}`
			: undefined
	);

	const defaultTriggerClass = $derived(
		variant === "destructive"
			? "inline-flex min-h-11 items-center rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-4 text-sm font-medium text-state-danger-ink transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			: "inline-flex min-h-11 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors duration-150 ease-out hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
	);

	const submitClass = $derived(
		variant === "destructive"
			? "inline-flex min-h-11 items-center rounded-lg bg-destructive px-4 text-sm font-medium text-destructive-foreground transition-colors duration-150 ease-out hover:bg-destructive/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
			: "inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors duration-150 ease-out hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
	);

	const setOpen = (next: boolean) => {
		if (open === next) {
			return;
		}

		open = next;
		onOpenChange?.(next);
	};

	const confirmControlled = async () => {
		if (onConfirm === undefined) {
			setOpen(false);

			return;
		}

		busy = true;
		localError = undefined;

		try {
			await onConfirm();
			setOpen(false);
		} catch (error_) {
			localError =
				error_ instanceof Error && error_.message.length > 0
					? error_.message
					: "Could not complete the action.";
		} finally {
			busy = false;
		}
	};
</script>

<AlertDialog.Root
	bind:open
	onOpenChange={(next) => {
		onOpenChange?.(next);
	}}
>
	{#if action !== undefined && label !== undefined}
		<AlertDialog.Trigger>
			{#snippet child({ props })}
				{#if triggerVariant !== undefined}
					<Button
						type="button"
						variant={triggerVariant}
						size={triggerSize}
						class={triggerClass ?? "min-h-11"}
						aria-label={triggerAriaLabel}
						disabled={triggerDisabled}
						{...props}
					>
						{@render triggerIcon?.()}
						{label}
					</Button>
				{:else}
					<Button
						type="button"
						class={triggerClass ?? defaultTriggerClass}
						aria-label={triggerAriaLabel}
						disabled={triggerDisabled}
						{...props}
					>
						{@render triggerIcon?.()}
						{label}
					</Button>
				{/if}
			{/snippet}
		</AlertDialog.Trigger>
	{/if}
	<AlertDialog.Content
		class="w-full max-w-md gap-4 rounded-[14px] border border-border bg-card p-5 text-card-foreground shadow-lg sm:max-w-md"
	>
		<AlertDialog.Header class="gap-1">
			<AlertDialog.Title class="text-base font-semibold">{title}</AlertDialog.Title>
			<AlertDialog.Description class="text-sm text-muted-foreground">
				{description}
			</AlertDialog.Description>
		</AlertDialog.Header>
		{#if resolvedError}
			<p
				class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
				role="alert"
			>
				{resolvedError}
			</p>
		{/if}
		{#if action !== undefined}
			<form
				{novalidate}
				method="POST"
				{action}
				class="flex flex-col gap-4"
				use:enhance={() => {
					busy = true;

					return async ({ result, update }) => {
						if (onResult !== undefined) {
							try {
								await onResult({
									close: () => {
										setOpen(false);
									},
									result,
									update,
								});
							} finally {
								busy = false;
							}

							return;
						}

						busy = false;
						setOpen(false);

						return update();
					};
				}}
				onsubmitcapture={() => {
					onSubmit?.();
					busy = true;
				}}
			>
				{#each Object.entries(fields) as [name, value] (name)}
					<input type="hidden" {name} {value} />
				{/each}
				{#if reasonLabel}
					<Field>
						<FieldLabel for={reasonId}>{reasonText}</FieldLabel>
						<Textarea
							id={reasonId}
							name={reasonName}
							required={reasonRequired}
							rows={3}
							placeholder={reasonPlaceholder}
						/>
					</Field>
				{/if}
				{@render children?.()}
				<div class="flex flex-wrap justify-end gap-2">
					<AlertDialog.Cancel type="button" variant="outline" class="min-h-11" disabled={busy}>
						{cancelLabel}
					</AlertDialog.Cancel>
					<Button
						type="submit"
						class={submitClass}
						disabled={busy || submitDisabled}
						aria-busy={busy}
					>
						{#if busy && pendingSpinner}
							<Spinner data-icon="inline-start" aria-label={pendingSpinnerLabel} />
						{:else if !busy}
							{@render submitIcon?.()}
						{/if}
						{busy ? pendingLabel : submitLabel}
					</Button>
				</div>
			</form>
		{:else}
			<div class="flex flex-col gap-4">
				{@render children?.()}
				<div class="flex flex-wrap justify-end gap-2">
					<AlertDialog.Cancel type="button" variant="outline" class="min-h-11" disabled={busy}>
						{cancelLabel}
					</AlertDialog.Cancel>
					<Button
						type="button"
						class={submitClass}
						disabled={busy || submitDisabled}
						aria-busy={busy}
						onclick={confirmControlled}
					>
						{#if busy && pendingSpinner}
							<Spinner data-icon="inline-start" aria-label={pendingSpinnerLabel} />
						{:else if !busy}
							{@render submitIcon?.()}
						{/if}
						{busy ? pendingLabel : submitLabel}
					</Button>
				</div>
			</div>
		{/if}
	</AlertDialog.Content>
</AlertDialog.Root>
