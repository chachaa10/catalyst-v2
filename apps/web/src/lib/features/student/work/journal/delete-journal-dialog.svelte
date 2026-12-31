<script lang="ts">
	import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";

	interface Props {
		dateLabel: string;
		deleteError?: string | undefined;
		entryDate: string;
		entryId: string;
		query: string;
	}

	let { dateLabel, deleteError, entryDate, entryId, query }: Props = $props();

	const deleteAction = $derived(
		`?date=${encodeURIComponent(entryDate)}${query.length > 0 ? `&q=${encodeURIComponent(query)}` : ""}&/delete`
	);
</script>

{#snippet triggerIcon()}
	<HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" aria-hidden="true" />
{/snippet}

<ConfirmDialog
	action={deleteAction}
	cancelLabel="Cancel"
	description={`Delete the private entry for ${dateLabel}? The entry is removed from your journal. You can write a new entry for this date later.`}
	error={deleteError}
	fields={{ entryId, returnQuery: query }}
	label="Delete entry"
	onResult={({ close, result, update }) => {
		if (result.type !== "failure") {
			close();
		}

		return update();
	}}
	pendingLabel="Deleting…"
	submitLabel="Delete entry"
	title="Delete journal entry?"
	triggerClass="min-h-11"
	triggerIcon={triggerIcon}
	triggerVariant="destructive"
	variant="destructive"
/>
