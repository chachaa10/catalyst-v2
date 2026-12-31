<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import LedgerPrintSheet from "#lib/features/student/work/ledger/ledger-print-sheet.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Print Apprentice Ledger · Student · Catalyst</title>
</svelte:head>

{#if data.result.kind === "error"}
	<FeedbackState
		kind="error"
		title="We could not load the printable Apprentice Ledger"
		description={data.result.message}
		href={data.retryHref}
		actionLabel="Try again"
	/>
{:else if data.result.kind === "ready"}
	<LedgerPrintSheet placementSlug={data.placementSlug} view={data.result.value} />
{/if}
