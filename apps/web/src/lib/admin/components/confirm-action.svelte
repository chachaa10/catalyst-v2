<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import {
		Dialog,
		DialogBackdrop,
		DialogClose,
		DialogContent,
		DialogDescription,
		DialogTitle,
		DialogTrigger,
		DialogViewport,
	} from "@ui-sdk/svelte/dialog";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Textarea } from "@ui-sdk/svelte/textarea";

	interface Props {
		action: string;
		label: string;
		title: string;
		description: string;
		submitLabel: string;
		fields?: Record<string, string>;
		reasonLabel?: string;
		reasonRequired?: boolean;
		variant?: "default" | "destructive";
	}

	let {
		action,
		label,
		title,
		description,
		submitLabel,
		fields = {},
		reasonLabel,
		reasonRequired = false,
		variant = "default",
	}: Props = $props();

	let open = $state(false);
	let busy = $state(false);

	const triggerClass = $derived(
		variant === "destructive"
			? "inline-flex min-h-11 items-center rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-4 text-sm font-medium text-state-danger-ink"
			: "inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
	);

	const submitClass = $derived(
		variant === "destructive"
			? "inline-flex min-h-11 items-center rounded-md bg-destructive px-4 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
			: "inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
	);
</script>

<Dialog bind:open>
	<DialogTrigger class={triggerClass}>{label}</DialogTrigger>
	<DialogBackdrop class="fixed inset-0 bg-scrim" />
	<DialogViewport class="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
		<DialogContent
			class="w-full max-w-md rounded-xl border border-border bg-card p-5 text-card-foreground shadow-lg"
		>
			<DialogTitle class="text-base font-semibold">{title}</DialogTitle>
			<DialogDescription class="mt-1 text-sm text-muted-foreground">
				{description}
			</DialogDescription>
			<form
				method="POST"
				{action}
				class="mt-4 flex flex-col gap-4"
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
					<Field name="reason">
						<FieldLabel>{reasonLabel}</FieldLabel>
						<Textarea name="reason" required={reasonRequired} rows={3} />
					</Field>
				{/if}
				<div class="flex flex-wrap justify-end gap-2">
					<DialogClose class={triggerClass}>Cancel</DialogClose>
					<Button type="submit" class={submitClass} disabled={busy}>{submitLabel}</Button>
				</div>
			</form>
		</DialogContent>
	</DialogViewport>
</Dialog>
