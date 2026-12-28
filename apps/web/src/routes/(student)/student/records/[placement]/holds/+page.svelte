<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import HoldsView from "#lib/features/student/work/holds/holds-view.svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const view = $derived(
		data.result.kind === "ready" ? data.result.value : null
	);

	const backHref = $derived(
		`/student/records/${encodeURIComponent(data.placementSlug)}`
	);
</script>

<svelte:head>
	<title>Placement holds · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Placement holds"
		description="Read-only record of formal school or company restrictions on your placement."
	>
		<Button href={backHref} variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4" aria-hidden="true" />
			Back to placement record
		</Button>
	</PageHeader>

	{#if data.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your placement holds"
			description={data.result.message}
			href={data.retryHref}
			actionLabel="Try again"
		/>
	{:else if view}
		<HoldsView {view} placementSlug={data.placementSlug} />
	{/if}
</div>
