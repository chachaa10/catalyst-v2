<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import NoticesView from "#lib/features/student/communication/notices-view.svelte";
	import { noticeFiltersHref } from "#lib/features/student/communication/helpers.ts";
	import type { NoticeThreadActionData } from "#lib/features/student/communication/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const actionForm: NoticeThreadActionData | undefined = $derived(form ?? undefined);

	const refreshHref = $derived(
		data.result.kind === "ready"
			? noticeFiltersHref(data.result.value.filters)
			: "/student/notifications"
	);
</script>

<svelte:head>
	<title>Notifications · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-5">
	<PageHeader
		title="Notifications"
		description="Updates about your applications, placement and records. Marking one read does not complete the task."
	/>

	{#if data.result.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your notifications"
			description={data.result.message}
			href={refreshHref}
			actionLabel="Try again"
		/>
	{:else}
		<NoticesView
			filters={data.result.value.filters}
			items={data.result.value.items}
			unreadCount={data.result.value.unreadCount}
			actionData={actionForm}
		/>
	{/if}
</div>