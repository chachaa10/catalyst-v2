<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import { formatStudentDateTime } from "#lib/features/student/format.ts";
	import { cn } from "#lib/utils.js";

	import InboxFilters from "./inbox-filters.svelte";
	import {
		inboxThreadHref,
		participantSummary,
		statusLabel,
		statusTone,
	} from "./helpers.ts";
	import type { InboxFilterState } from "./helpers.ts";
	import type { InboxListData } from "./types.ts";

	interface Props {
		basePath: string;
		filters: InboxFilterState;
		list: InboxListData;
		selectedSlug?: string | null;
	}

	let { basePath, filters, list, selectedSlug = null }: Props = $props();

	const hasFilters = $derived(
		filters.q.trim().length > 0 ||
			filters.category !== "all" ||
			filters.view !== "all"
	);
</script>

<div class="flex min-w-0 flex-col gap-3">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<InboxFilters {basePath} {filters} />
		<p class="text-xs text-muted-foreground">
			{list.items.length}
			{list.items.length === 1 ? "conversation" : "conversations"}
		</p>
	</div>

	{#if list.items.length === 0}
		<div class="rounded-xl border border-border bg-card p-4">
			{#if hasFilters}
				<FeedbackState
					kind="empty"
					title="No conversations match this view"
					description="Try another view or clear the filters."
					href={basePath}
					actionLabel="Clear filters"
				/>
			{:else}
				<FeedbackState
					kind="empty"
					title="No conversations yet"
					description="Start one from a record below."
				/>
			{/if}
		</div>
	{:else}
		<ul class="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
			{#each list.items as thread (thread.id)}
				{@const selected = selectedSlug === thread.slug}
				<li>
					<a
						href={resolve(toAppPath(inboxThreadHref(thread.slug, filters, basePath)))}
						aria-current={selected ? "page" : undefined}
						class={cn(
							"flex flex-col gap-1 px-4 py-3.5 no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
							selected ? "bg-state-info-soft" : "hover:bg-muted/60"
						)}
					>
						<div class="flex items-start justify-between gap-2">
							<div class="flex min-w-0 items-center gap-2">
								{#if thread.unreadCount > 0}
									<span
										class="size-2 shrink-0 rounded-full bg-state-info-ink"
										aria-hidden="true"
									></span>
								{/if}
								<p
									class={cn(
										"truncate text-sm text-foreground",
										thread.unreadCount > 0 ? "font-semibold" : "font-medium"
									)}
								>
									{thread.title}
								</p>
							</div>
							<div class="flex shrink-0 items-center gap-1.5">
								{#if thread.unreadCount > 0}
									<span class="text-xs font-medium text-state-info-ink">
										{thread.unreadCount} unread
									</span>
								{/if}
								{#if thread.status !== "open"}
									<StatusBadge
										label={statusLabel(thread.status)}
										tone={statusTone(thread.status)}
									/>
								{/if}
							</div>
						</div>
						<p
							class={cn(
								"truncate text-xs",
								selected ? "text-foreground/80" : "text-muted-foreground"
							)}
						>
							{thread.contextLabel}
						</p>
						{#if thread.lastMessagePreview.length > 0}
							<p
								class={cn(
									"truncate text-sm",
									selected ? "text-foreground/80" : "text-muted-foreground"
								)}
							>
								{thread.lastMessagePreview}
							</p>
						{/if}
						<p
							class={cn(
								"flex flex-wrap items-center gap-x-2 text-xs",
								selected ? "text-foreground/80" : "text-muted-foreground"
							)}
						>
							<span>{formatStudentDateTime(thread.lastMessageAt)}</span>
							<span aria-hidden="true">·</span>
							<span class="truncate">
								{participantSummary(thread.participantNames)}
							</span>
						</p>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>