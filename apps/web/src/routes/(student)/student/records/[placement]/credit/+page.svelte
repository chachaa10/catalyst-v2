<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import CreditSummary from "#lib/features/student/work/credit/credit-summary.svelte";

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
	<title>Work credit summary · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Work credit summary"
		description="Rendered, verified, pending, withheld, credited and remaining minutes against your locked target."
	>
		<Button href={backHref} variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4" aria-hidden="true" />
			Back to placement record
		</Button>
	</PageHeader>

	{#if data.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your work credit summary"
			description={data.result.message}
			href={data.retryHref}
			actionLabel="Try again"
		/>
	{:else if view}
		<CreditSummary {view} placementSlug={data.placementSlug} />
        <Button href={backHref + "/pef"} variant="outline">Performance evaluation</Button>
	{/if}
</div>
