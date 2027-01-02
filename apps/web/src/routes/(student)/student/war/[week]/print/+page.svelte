<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import WarPrintSheet from "#lib/features/student/work/war/war-print-sheet.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	const backHref = $derived(`/student/war/${loaded.week}`);
</script>

<svelte:head>
	<title>Print weekly report · Student · Catalyst</title>
</svelte:head>

{#if loaded.war.kind === "error"}
	<FeedbackState
		kind="error"
		title="We could not load the printable weekly report"
		description={loaded.war.message}
		href={backHref}
		actionLabel="Back to week"
	/>
{:else if loaded.war.kind === "blocked"}
	<FeedbackState
		kind="empty"
		title="This week is not open for printing"
		description={loaded.war.blockedReason}
		href="/student/war"
		actionLabel="Back to weekly reports"
	/>
{:else}
	<WarPrintSheet week={loaded.war} />
{/if}
