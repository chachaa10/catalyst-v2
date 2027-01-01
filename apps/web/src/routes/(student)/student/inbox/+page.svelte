<script lang="ts">
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import InboxContextList from "#lib/features/student/communication/inbox-context-list.svelte";
	import InboxThreadList from "#lib/features/student/communication/inbox-thread-list.svelte";
	import {
		inboxHref,
		normalizeInboxCategory,
		normalizeInboxView,
	} from "#lib/features/student/communication/helpers.ts";
	import type { InboxFilterState } from "#lib/features/student/communication/helpers.ts";
	import type { InboxPageActionData } from "#lib/features/student/communication/types.ts";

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

	const actionForm: InboxPageActionData | undefined = $derived(form ?? undefined);

	const startError = $derived(
		actionForm?.intent === "start" ? actionForm.error : undefined
	);
</script>

<svelte:head>
	<title>Inbox · Student · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-5">
	<PageHeader
		title="Inbox"
		description="Conversations tied to your records with your adviser or school office."
	/>

	<div class="flex w-full max-w-4xl flex-col gap-4">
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
				href={inboxHref(filters)}
				actionLabel="Try again"
			/>
		{:else}
			<InboxThreadList basePath="/student/inbox" {filters} list={data.list.value} />
			<InboxContextList contexts={data.contexts} {filters} />
		{/if}
	</div>
</div>