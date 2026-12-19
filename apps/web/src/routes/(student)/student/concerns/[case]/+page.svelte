<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import ConcernDetail from "#lib/features/student/account/concerns/concern-detail.svelte";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const concern = $derived(
		data.concern.kind === "ready" ? data.concern.value : null
	);
</script>

<svelte:head>
	<title>{concern === null ? "Concern" : concern.subject} · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.concern.kind === "error"}
		<PageHeader
			title="Confidential concern"
			description="We could not load this case."
		/>
		<FeedbackState
			kind="error"
			title="We could not load this concern"
			description={data.concern.message}
			href={`/student/concerns/${encodeURIComponent(data.reference)}`}
			actionLabel="Try again"
		/>
	{:else if concern}
		<PageHeader
			title={concern.subject}
			description={`Confidential concern · Submitted ${formatStudentDateTime(concern.createdAt)}`}
		>
			<Button href="/student/requests" variant="outline" class="min-h-11">
				Back to requests
			</Button>
		</PageHeader>
		<ConcernDetail {concern} />
	{/if}
</div>
