<script lang="ts">
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import InboxThreadList from "#lib/features/student/communication/inbox-thread-list.svelte";
	import InboxThreadView from "#lib/features/student/communication/inbox-thread-view.svelte";
	import {
		inboxHref,
		inboxThreadHref,
		normalizeInboxCategory,
		normalizeInboxView,
	} from "#lib/features/student/communication/helpers.ts";
	import type { InboxFilterState } from "#lib/features/student/communication/helpers.ts";
	import type { InboxThreadActionData } from "#lib/features/student/communication/types.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const filters = $derived<InboxFilterState>({
		category: normalizeInboxCategory(data.query.category),
		q: data.query.q,
		view: normalizeInboxView(data.query.view),
	});

	const actionForm: InboxThreadActionData | undefined = $derived(form ?? undefined);

	const basePath = $derived(
		`/student/inbox/${encodeURIComponent(data.threadSlug)}`
	);

	const refreshHref = $derived(inboxThreadHref(data.threadSlug, filters));
</script>

<svelte:head>
	<title>Inbox · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-5">
	<PageHeader title="Inbox" description="Read and reply inside this record conversation." />

	{#if data.page.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load this conversation"
			description={data.page.message}
			href={refreshHref}
			actionLabel="Try again"
		/>
		<Button href={inboxHref(filters)} variant="outline" class="min-h-11 self-start">
			Back to Inbox
		</Button>
	{:else}
		<div class="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
			<div class="hidden min-w-0 lg:block">
				{#if data.page.list.kind === "ready"}
					<InboxThreadList
						{basePath}
						{filters}
						list={data.page.list.value}
						selectedSlug={data.threadSlug}
					/>
				{:else}
					<FeedbackState
						kind="error"
						title="We could not load your conversations"
						description={data.page.list.message}
						href={refreshHref}
						actionLabel="Try again"
					/>
				{/if}
			</div>
			<div class="min-w-0">
				<InboxThreadView
					thread={data.page.thread}
					{filters}
					actionData={actionForm}
					sendNonce={data.sendNonce}
				/>
			</div>
		</div>
	{/if}
</div>