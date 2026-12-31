<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";

	import NoticeRow from "./notice-row.svelte";
	import NoticesFilters from "./notices-filters.svelte";
	import type {
		NoticeFiltersData,
		NoticeThreadActionData,
		StudentNoticeItemView,
	} from "./types.ts";

	interface Props {
		actionData: NoticeThreadActionData | undefined;
		unreadCount: number;
		items: StudentNoticeItemView[];
		filters: NoticeFiltersData;
	}

	let { actionData, unreadCount, items, filters }: Props = $props();

	let bulkBusy = $state(false);

	const hasActiveFilters = $derived(
		filters.search.trim().length > 0 ||
			filters.category !== null ||
			filters.from.length > 0 ||
			filters.to.length > 0
	);

	const bulk = $derived(actionData?.bulk);
	const marked = $derived(actionData?.marked);
	const opened = $derived(actionData?.opened);
	const actionError = $derived(actionData?.error);
</script>

<div class="flex flex-col gap-5">
	<NoticesFilters {filters} />

	{#if bulk !== undefined}
		<Alert.Root
			class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
		>
			<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
			<Alert.Title>{bulk.title}</Alert.Title>
			<Alert.Description class="text-foreground/80">{bulk.text}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if marked !== undefined}
		<Alert.Root
			class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
		>
			<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
			<Alert.Title>{marked.title}</Alert.Title>
			<Alert.Description class="text-foreground/80">{marked.text}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if opened !== undefined}
		<Alert.Root>
			<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
			<Alert.Title>{opened.title}</Alert.Title>
			<Alert.Description>{opened.text}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if actionError !== undefined}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>Notification not updated</Alert.Title>
			<Alert.Description>{actionError}</Alert.Description>
		</Alert.Root>
	{/if}

	<div class="flex flex-wrap items-center justify-between gap-3">
		<p class="text-sm text-muted-foreground">
			{items.length}
			{items.length === 1 ? "notification" : "notifications"}
			· {unreadCount} unread
		</p>
		{#if unreadCount > 0}
			<form
				method="POST"
				action="?/markAll"
				novalidate
				use:enhance={() => {
					bulkBusy = true;
					return ({ update }) => {
						bulkBusy = false;
						return update();
					};
				}}
			>
				<Button
					type="submit"
					variant="outline"
					class="min-h-11"
					disabled={bulkBusy}
					aria-busy={bulkBusy}
				>
					{#if bulkBusy}
						<Spinner
							data-icon="inline-start"
							aria-label="Marking all notifications read"
						/>
						Marking all read…
					{:else}
						<HugeiconsIcon
							icon={CheckmarkCircle01Icon}
							data-icon="inline-start"
							aria-hidden="true"
						/>
						Mark all read
					{/if}
				</Button>
			</form>
		{/if}
	</div>

	<Alert.Root>
		<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
		<Alert.Title>Read state does not complete tasks</Alert.Title>
		<Alert.Description>
			Marking a notice as read changes only its read state. The related record
			and task stay pending until you act on them.
		</Alert.Description>
	</Alert.Root>

	{#if items.length === 0}
		{#if hasActiveFilters}
			<FeedbackState
				kind="empty"
				title="No notifications match these filters"
				description="Try another view, category, search or date range."
				href="/student/notifications"
				actionLabel="Clear filters"
			/>
		{:else if filters.view === "unread"}
			<FeedbackState
				kind="empty"
				title="No unread notifications"
				description="You have read every notice. New events appear here when records change."
				href="/student/notifications"
				actionLabel="View all notifications"
			/>
		{:else}
			<FeedbackState
				kind="empty"
				title="No notifications yet"
				description="Notices about applications, placement, requirements and messages appear here when records change. Tasks stay in their own records."
				href="/student"
				actionLabel="Back to Home"
			/>
		{/if}
	{:else}
		<Card.Root class="min-w-0 gap-0 overflow-hidden py-0">
			<ul class="flex flex-col divide-y divide-border">
				{#each items as notice (notice.id)}
					<NoticeRow {notice} />
				{/each}
			</ul>
		</Card.Root>
	{/if}
</div>
