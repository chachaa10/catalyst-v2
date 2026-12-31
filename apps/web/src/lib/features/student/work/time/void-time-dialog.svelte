<script lang="ts">
	import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";

	interface Props {
		date: string;
		dateLabel: string;
		slug: string;
		triggerLabel: string;
		voidError?: string | undefined;
		week: string;
	}

	let { date, dateLabel, slug, triggerLabel, voidError, week }: Props = $props();

	const voidAction = $derived(
		`?week=${encodeURIComponent(week)}&date=${encodeURIComponent(date)}&/void`
	);
</script>

{#snippet triggerIcon()}
	<HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" aria-hidden="true" />
{/snippet}

<ConfirmDialog
	action={voidAction}
	cancelLabel="Cancel"
	description={`Discard the time record for ${dateLabel}? The record status becomes voided and it leaves your weekly grid. This cannot be undone.`}
	error={voidError}
	fields={{ slug, date, week }}
	label={triggerLabel}
	onResult={({ close, result, update }) => {
		if (result.type !== "failure") {
			close();
		}

		return update();
	}}
	pendingLabel="Discarding…"
	submitLabel="Discard record"
	title="Discard time record?"
	triggerClass="min-h-11"
	triggerIcon={triggerIcon}
	triggerVariant="destructive"
	variant="destructive"
/>
