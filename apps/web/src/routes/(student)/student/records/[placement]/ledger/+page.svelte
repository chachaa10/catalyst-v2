<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import PrinterIcon from "@hugeicons/core-free-icons/PrinterIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import LedgerView from "#lib/features/student/work/ledger/ledger-view.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const backHref = $derived(
		`/student/records/${encodeURIComponent(data.placementSlug)}`
	);

	const printHref = $derived(
		`/student/records/${encodeURIComponent(data.placementSlug)}/ledger/print`
	);
</script>

<svelte:head>
	<title>Apprentice Ledger · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Apprentice Ledger"
		description="A prefilled practice record for your student, placement and department periods. The Ledger adds no official credit."
	>
		<Button href={backHref} variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4" aria-hidden="true" />
			Back to placement record
		</Button>
		<Button href={printHref} variant="outline" class="min-h-11">
			<HugeiconsIcon icon={PrinterIcon} class="size-4" aria-hidden="true" />
			Print Ledger
		</Button>
	</PageHeader>

	{#if data.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your Apprentice Ledger"
			description={data.result.message}
			href={data.retryHref}
			actionLabel="Try again"
		/>
	{:else if data.result.kind === "ready"}
		<LedgerView
			view={data.result.value}
			placementSlug={data.placementSlug}
			form={form ?? undefined}
		/>
	{/if}
</div>
