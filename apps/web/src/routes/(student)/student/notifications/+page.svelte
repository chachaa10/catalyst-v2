<script lang="ts">
	import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import NoticesView from "#lib/features/student/communication/notices-view.svelte";
	import { noticeFiltersHref } from "#lib/features/student/communication/helpers.ts";
	import type { NoticeThreadActionData } from "#lib/features/student/communication/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const actionForm = $derived(
		form === null || form === undefined
			? undefined
			: (form as unknown as NoticeThreadActionData)
	);

	const refreshHref = $derived(
		data.result.kind === "ready"
			? noticeFiltersHref(data.result.value.filters)
			: "/student/notifications"
	);
</script>

<svelte:head>
	<title>Notifications · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Notifications"
		description="Personal events and required actions. Opening or marking a notice as read never completes the related task."
	>
		<Button href={refreshHref} variant="outline" class="min-h-11">
			<HugeiconsIcon
				icon={RefreshIcon}
				data-icon="inline-start"
				aria-hidden="true"
			/>
			Refresh
		</Button>
	</PageHeader>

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
