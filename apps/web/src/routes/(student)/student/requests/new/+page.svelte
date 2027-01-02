<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import AnnouncementInquiryForm from "#lib/features/student/account/requests/announcement-inquiry-form.svelte";
	import NewRequestView from "#lib/features/student/account/requests/new-request-view.svelte";
	import type { RequestActionData } from "#lib/features/student/account/requests/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const options = $derived(
		loaded.page?.kind === "ready" ? loaded.page.value : null
	);

	const inquiry = $derived(loaded.announcementInquiry);

	const announcementContext = $derived(
		inquiry?.kind === "ready" ? inquiry.value : null
	);

	const actionForm: RequestActionData | undefined = $derived(form ?? undefined);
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

		{#if loaded.page?.kind === "error"}
			<FeedbackState
				kind="error"
				title="We could not load the request options"
				description={loaded.page.message}
				href="/student/requests/new"
				actionLabel="Try again"
			/>
		{:else if options}
			<NewRequestView
				form={actionForm}
				{options}
				selectedType={loaded.selectedType}
			/>
		{/if}
	{/if}
</div>
