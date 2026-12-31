<script lang="ts">
	import { enhance } from "$app/forms";
	import type { Snippet } from "svelte";

	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	interface Props {
		action?: string | undefined;
		cancelLabel?: string;
		children?: Snippet | undefined;
		description: string;
		error?: string | undefined;
		fields?: Record<string, string>;
		label?: string | undefined;
		onConfirm?: (() => void | Promise<void>) | undefined;
		open?: boolean;
		pendingLabel?: string;
		reasonLabel?: string | undefined;
		reasonName?: string;
		reasonPlaceholder?: string;
		reasonRequired?: boolean;
		submitLabel: string;
		title: string;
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
		onConfirm,
		open = $bindable(false),
		pendingLabel = "Submitting…",
		reasonLabel,
		reasonName = "reason",
		reasonPlaceholder,
		reasonRequired = false,
		submitLabel,
		title,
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

	const triggerClass = $derived(
		variant === "destructive"
			? "inline-flex min-h-11 items-center rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-4 text-sm font-medium text-state-danger-ink transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
			: "inline-flex min-h-11 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors duration-150 ease-out hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
	);

	const submitClass = $derived(
		variant === "destructive"
			? "inline-flex min-h-11 items-center rounded-lg bg-destructive px-4 text-sm font-medium text-destructive-foreground transition-colors duration-150 ease-out hover:bg-destructive/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
			: "inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors duration-150 ease-out hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
	);

	const confirmControlled = async () => {
		if (onConfirm === undefined) {
			open = false;

			return;
		}

		busy = true;
		localError = undefined;

		try {
			await onConfirm();
			open = false;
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

<AlertDialog.Root bind:open>
	{#if action !== undefined && label !== undefined}
		<AlertDialog.Trigger>
			{#snippet child({ props })}
				<Button type="button" class={triggerClass} {...props}>{label}</Button>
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
				novalidate
				method="POST"
				{action}
				class="flex flex-col gap-4"
				use:enhance={() =>
					({ update }) => {
						busy = false;
						open = false;
						return update();
					}}
				onsubmitcapture={() => {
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
						disabled={busy}
						aria-busy={busy}
					>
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
						disabled={busy}
						aria-busy={busy}
						onclick={confirmControlled}
					>
						{busy ? pendingLabel : submitLabel}
					</Button>
				</div>
			</div>
		{/if}
	</AlertDialog.Content>
</AlertDialog.Root>
