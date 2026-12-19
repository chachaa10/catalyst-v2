<script lang="ts">
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import AnnouncementInquiryForm from "#lib/features/student/account/requests/announcement-inquiry-form.svelte";
	import NewRequestView from "#lib/features/student/account/requests/new-request-view.svelte";
	import type { RequestActionData } from "#lib/features/student/account/requests/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const options = $derived(
		data.page?.kind === "ready" ? data.page.value : null
	);
	const inquiry = $derived(data.announcementInquiry);
	const announcementContext = $derived(
		inquiry?.kind === "ready" ? inquiry.value : null
	);

	const actionForm = $derived(
		form === null || form === undefined
			? undefined
			: (form as unknown as RequestActionData)
	);
</script>

<svelte:head>
	<title>
		{announcementContext
			? `Ask about ${announcementContext.title} · `
			: "New request · "}Help and requests · Student · Catalyst
	</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if inquiry !== null}
		<PageHeader
			title="Ask about this announcement"
			description="Send a private question about this notice to its author. Only you and the author can read the conversation."
		>
			{#if announcementContext}
				<Button
					href={announcementContext.recordHref}
					variant="outline"
					class="min-h-11"
				>
					Back to announcement
				</Button>
			{:else}
				<Button href="/student/announcements" variant="outline" class="min-h-11">
					Back to announcements
				</Button>
			{/if}
		</PageHeader>

		{#if inquiry.kind === "error"}
			<FeedbackState
				kind="error"
				title="This announcement is not available"
				description={inquiry.message}
				href="/student/announcements"
				actionLabel="Back to announcements"
			/>
		{:else}
			<AnnouncementInquiryForm context={inquiry.value} form={actionForm} />
		{/if}
	{:else}
		<PageHeader
			title="New request"
			description="Choose the request type that fits what you need. Only supported request types are shown."
		>
			<Button href="/student/requests" variant="outline" class="min-h-11">
				Back to requests
			</Button>
		</PageHeader>

		{#if data.page?.kind === "error"}
			<FeedbackState
				kind="error"
				title="We could not load the request options"
				description={data.page.message}
				href="/student/requests/new"
				actionLabel="Try again"
			/>
		{:else if options}
			<NewRequestView
				form={actionForm}
				{options}
				selectedType={data.selectedType}
			/>
		{/if}
	{/if}
</div>
