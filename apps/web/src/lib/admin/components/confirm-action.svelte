<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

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

	const reasonId = $props.id();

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
</script>

<Dialog.Root bind:open>
	<Dialog.Trigger>
		{#snippet child({ props })}
			<Button type="button" class={triggerClass} {...props}>{label}</Button>
		{/snippet}
	</Dialog.Trigger>
	<Dialog.Content
		showCloseButton={false}
		class="w-full max-w-md rounded-[14px] border border-border bg-card p-5 text-card-foreground shadow-lg"
	>
		<Dialog.Title class="text-base font-semibold">{title}</Dialog.Title>
		<Dialog.Description class="mt-1 text-sm text-muted-foreground">
			{description}
		</Dialog.Description>
		<form novalidate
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
				<Field>
					<FieldLabel for={reasonId}>{reasonLabel}{reasonRequired ? "" : " (optional)"}</FieldLabel>
					<Textarea id={reasonId} name="reason" required={reasonRequired} rows={3} />
				</Field>
			{/if}
			<div class="flex flex-wrap justify-end gap-2">
				<Dialog.Close>
					{#snippet child({ props })}
						<Button type="button" class={triggerClass} {...props}>Cancel</Button>
					{/snippet}
				</Dialog.Close>
				<Button type="submit" class={submitClass} disabled={busy} aria-busy={busy}>
					{busy ? "Submitting…" : submitLabel}
				</Button>
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>
