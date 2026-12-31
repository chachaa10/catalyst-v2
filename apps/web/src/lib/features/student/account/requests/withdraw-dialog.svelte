<script lang="ts">
	import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import { settle } from "#lib/settle.ts";

	import { requestFiltersQuery } from "./helpers.ts";
	import type { RequestFilters } from "./helpers.ts";

	interface Props {
		error?: string | undefined;
		filters: RequestFilters;
		office: string;
		subjectLabel: string;
	}

	let { error, filters, office, subjectLabel }: Props = $props();

	const withdrawAction = $derived.by(() => {
		const text = requestFiltersQuery(filters);

		return text.length > 0 ? `?/withdraw&${text}` : "?/withdraw";
	});
</script>

{#snippet triggerIcon()}
	<HugeiconsIcon icon={Cancel01Icon} data-icon="inline-start" aria-hidden="true" />
{/snippet}

<ConfirmDialog
	action={withdrawAction}
	cancelLabel="Keep request"
	description={`Withdraw the ${subjectLabel}? The request becomes cancelled, ${office} stops reviewing it, and you cannot reopen the same request. You can submit a new request later.`}
	{error}
	label="Withdraw request"
	onResult={async ({ close, result, update }) => {
		const outcome = await settle(() => update());

		if (result.type !== "failure") {
			close();
		}

		if (!outcome.ok) {
			throw outcome.error;
		}
	}}
	pendingLabel="Withdrawing request…"
	pendingSpinner
	pendingSpinnerLabel="Withdrawing request"
	submitLabel="Withdraw request"
	title="Withdraw this request?"
	triggerClass="min-h-11"
	triggerIcon={triggerIcon}
	triggerVariant="destructive"
	variant="destructive"
/>
