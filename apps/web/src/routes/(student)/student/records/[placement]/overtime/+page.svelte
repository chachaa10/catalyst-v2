<script lang="ts">
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import OvertimeView from "#lib/features/student/work/overtime/overtime-view.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const backHref = $derived(
		`/student/records/${encodeURIComponent(data.placementSlug)}`
	);
</script>

<svelte:head>
	<title>Overtime letters · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Overtime letters"
		description="Submit a signed company or supervisor letter for work beyond the daily regular limit. Your adviser decides once."
	>
		<Button href={backHref} variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4" aria-hidden="true" />
			Back to OJT records
		</Button>
	</PageHeader>

	{#if data.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your overtime letters"
			description={data.result.message}
			href={data.retryHref}
			actionLabel="Try again"
		/>
	{:else if data.result.kind === "ready"}
		<OvertimeView
			placementSlug={data.placementSlug}
			view={data.result.value}
			form={form ?? undefined}
		/>
	{/if}
</div>
