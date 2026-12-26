<script lang="ts">
	import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import InboxThreadList from "#lib/features/student/communication/inbox-thread-list.svelte";
	import InboxThreadView from "#lib/features/student/communication/inbox-thread-view.svelte";
	import {
		inboxHref,
		inboxThreadHref,
		normalizeInboxCategory,
		normalizeInboxView,
	} from "#lib/features/student/communication/helpers.ts";
	import type { InboxFilterState } from "#lib/features/student/communication/helpers.ts";

	import type {
		RepresentativeInboxThreadActionData,
		RepresentativeInboxThreadPageData,
	} from "./types.ts";

	interface Props {
		data: RepresentativeInboxThreadPageData;
		form: RepresentativeInboxThreadActionData | undefined;
	}

	let { data, form }: Props = $props();

	const basePath = "/company-representative/inbox";

	const filters = $derived<InboxFilterState>({
		category: normalizeInboxCategory(data.query.category),
		q: data.query.q,
		view: normalizeInboxView(data.query.view),
	});

	const refreshHref = $derived(
		inboxThreadHref(data.threadSlug, filters, basePath)
	);
</script>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Inbox"
		description="Read and reply inside an authorized application conversation."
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

	{#if data.page.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load this conversation"
			description={data.page.message}
			href={refreshHref}
			actionLabel="Try again"
		/>
		<Button href={inboxHref(filters, basePath)} variant="outline" class="min-h-11 self-start">
			Back to Inbox
		</Button>
	{:else}
		<div class="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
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
					{basePath}
					thread={data.page.thread}
					{filters}
					actionData={form}
					sendNonce={data.sendNonce}
				/>
			</div>
		</div>
	{/if}
</div>
