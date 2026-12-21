<script lang="ts">
	import { enhance } from "$app/forms";
	import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";

	interface Props {
		dateLabel: string;
		deleteError?: string | undefined;
		entryDate: string;
		entryId: string;
		query: string;
	}

	let { dateLabel, deleteError, entryDate, entryId, query }: Props = $props();

	let open = $state(false);
	let busy = $state(false);
</script>

<Dialog.Root bind:open>
	<Dialog.Trigger>
		{#snippet child({ props })}
			<Button type="button" variant="destructive" class="min-h-11" {...props}>
				<HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" aria-hidden="true" />
				Delete entry
			</Button>
		{/snippet}
	</Dialog.Trigger>
	<Dialog.Content
		showCloseButton={false}
		class="w-full max-w-md rounded-[14px] border border-border bg-card p-5 text-card-foreground shadow-lg"
	>
		<Dialog.Header>
			<Dialog.Title class="text-base font-semibold">Delete journal entry?</Dialog.Title>
			<Dialog.Description class="text-sm text-muted-foreground">
				Delete the private entry for {dateLabel}? The entry is removed from your journal. You
				can write a new entry for this date later.
			</Dialog.Description>
		</Dialog.Header>
		{#if deleteError}
			<p
				class="rounded-lg border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm font-medium text-state-danger-ink"
				role="alert"
			>
				{deleteError}
			</p>
		{/if}
		<form
			novalidate
			method="POST"
			action={`?date=${encodeURIComponent(entryDate)}${query.length > 0 ? `&q=${encodeURIComponent(query)}` : ""}&/delete`}
			class="flex flex-col gap-4"
			use:enhance={() => {
				busy = true;
				return ({ result, update }) => {
					busy = false;

					if (result.type !== "failure") {
						open = false;
					}

					return update();
				};
			}}
		>
			<input type="hidden" name="entryId" value={entryId} />
			<input type="hidden" name="returnQuery" value={query} />
			<div class="flex flex-wrap justify-end gap-2">
				<Dialog.Close>
					{#snippet child({ props })}
						<Button type="button" variant="outline" class="min-h-11" {...props}>
							Cancel
						</Button>
					{/snippet}
				</Dialog.Close>
				<Button
					type="submit"
					variant="destructive"
					class="min-h-11"
					disabled={busy}
					aria-busy={busy}
				>
					{busy ? "Deleting…" : "Delete entry"}
				</Button>
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>
