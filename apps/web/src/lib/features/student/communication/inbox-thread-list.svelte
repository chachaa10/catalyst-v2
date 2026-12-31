<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Card from "#lib/components/ui/card/index.js";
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

<div class="flex min-w-0 flex-col gap-4">
	<InboxFilters {basePath} {filters} />

	<Card.Root class="min-w-0 gap-0 overflow-hidden py-0">
		<div class="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
			<p class="text-sm font-medium text-foreground">
				{list.items.length}
				{list.items.length === 1 ? "conversation" : "conversations"}
			</p>
		</div>

		{#if list.items.length === 0}
			<div class="p-4">
				{#if hasFilters}
					<FeedbackState
						kind="empty"
						title="No conversations match these filters"
						description="Try another view, category or search term. Your existing conversations stay available."
						href={basePath}
						actionLabel="Clear filters"
					/>
				{:else}
					<FeedbackState
						kind="empty"
						title="No conversations yet"
						description="Use an authorized record below to start a conversation with your adviser or the reviewed office."
					/>
				{/if}
			</div>
		{:else}
			<ul class="flex flex-col divide-y divide-border">
				{#each list.items as thread (thread.id)}
					{@const selected = selectedSlug === thread.slug}
					<li>
						<a
							href={resolve(toAppPath(inboxThreadHref(thread.slug, filters, basePath)))}
							aria-current={selected ? "page" : undefined}
							class={cn(
								"relative flex flex-col gap-1 px-4 py-3.5 no-underline outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
								selected ? "bg-state-info-soft" : "hover:bg-muted/60"
							)}
						>
							<span
								aria-hidden="true"
								class={cn(
									"absolute inset-y-2 start-0 w-[3px] rounded-full",
									selected ? "bg-state-info-ink" : "bg-transparent"
								)}
							></span>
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
	</Card.Root>
</div>
