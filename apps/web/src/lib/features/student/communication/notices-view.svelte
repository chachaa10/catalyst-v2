<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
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

<div class="flex flex-col gap-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<NoticesFilters {filters} />
		<div class="flex flex-wrap items-center gap-3">
			<p class="text-sm text-muted-foreground">
				{unreadCount > 0 ? `${unreadCount} unread` : "All read"}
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
	</div>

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

	{#if items.length === 0}
		{#if hasActiveFilters}
			<FeedbackState
				kind="empty"
				title="No notifications match these filters"
				description="Try another view or clear the filters."
				href="/student/notifications"
				actionLabel="Clear filters"
			/>
		{:else if filters.view === "unread"}
			<FeedbackState
				kind="empty"
				title="No unread notifications"
				description="You have read every notice. New updates appear here when records change."
				href="/student/notifications"
				actionLabel="View all notifications"
			/>
		{:else}
			<FeedbackState
				kind="empty"
				title="No notifications yet"
				description="Updates about your applications, placement and records appear here."
				href="/student"
				actionLabel="Back to Home"
			/>
		{/if}
	{:else}
		<ul class="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
			{#each items as notice (notice.id)}
				<NoticeRow {notice} />
			{/each}
		</ul>
	{/if}
</div>