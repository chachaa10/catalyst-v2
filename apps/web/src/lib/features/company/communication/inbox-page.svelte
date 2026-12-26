<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import InboxContextList from "#lib/features/student/communication/inbox-context-list.svelte";
	import InboxThreadList from "#lib/features/student/communication/inbox-thread-list.svelte";
	import {
		inboxHref,
		normalizeInboxCategory,
		normalizeInboxView,
	} from "#lib/features/student/communication/helpers.ts";
	import type { InboxFilterState } from "#lib/features/student/communication/helpers.ts";
	import type { InboxPageActionData } from "#lib/features/student/communication/types.ts";

	import type { RepresentativeInboxPageData } from "./types.ts";

	interface Props {
		data: RepresentativeInboxPageData;
		form: InboxPageActionData | undefined;
	}

	let { data, form }: Props = $props();

	const basePath = "/company-representative/inbox";

	const filters = $derived<InboxFilterState>({
		category: normalizeInboxCategory(data.query.category),
		q: data.query.q,
		view: normalizeInboxView(data.query.view),
	});

	const startError = $derived(
		form?.intent === "start" ? form.error : undefined
	);
</script>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Inbox"
		description="Record-based conversations with applicants. Only authorized participants can read each thread."
	>
		<Button href={inboxHref(filters, basePath)} variant="outline" class="min-h-11">
			<HugeiconsIcon
				icon={RefreshIcon}
				data-icon="inline-start"
				aria-hidden="true"
			/>
			Refresh
		</Button>
	</PageHeader>

	{#if data.startNotice}
		<Alert.Root>
			<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
			<Alert.Title>Conversation not started</Alert.Title>
			<Alert.Description>{data.startNotice}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if startError}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>Conversation not started</Alert.Title>
			<Alert.Description>{startError}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if data.list.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load your inbox"
			description={data.list.message}
			href={inboxHref(filters, basePath)}
			actionLabel="Try again"
		/>
	{:else}
		<div class="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
			<div class="min-w-0">
				<InboxThreadList
					{basePath}
					{filters}
					list={data.list.value}
				/>
			</div>
			<div class="hidden min-w-0 lg:block">
				<Card.Root>
					<Card.Header>
						<Card.Title class="text-lg">Select a conversation</Card.Title>
						<Card.Description>
							Choose a thread from the list to read its messages and reply.
							Start a new one from an authorized application below.
						</Card.Description>
					</Card.Header>
					<Card.Content class="flex flex-col gap-4">
						<Alert.Root>
							<HugeiconsIcon icon={InboxIcon} aria-hidden="true" />
							<Alert.Title>Scoped to current applications</Alert.Title>
							<Alert.Description>
								Each thread belongs to one application attempt. Access is
								rechecked on every read, send and download.
							</Alert.Description>
						</Alert.Root>
					</Card.Content>
				</Card.Root>
			</div>
		</div>

		<InboxContextList {basePath} contexts={data.contexts} {filters} />
	{/if}
</div>
