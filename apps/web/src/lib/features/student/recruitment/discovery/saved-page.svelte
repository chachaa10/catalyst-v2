<script lang="ts">
	import MapPinIcon from "@hugeicons/core-free-icons/MapPinIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import PageHeader from "#lib/features/student/components/page-header.svelte";

	import BookmarkButton from "./bookmark-button.svelte";
	import PostingCard from "./posting-card.svelte";
	import SavedSearchItem from "./saved-search-item.svelte";
	import type { SavedPageData } from "./types.ts";
	import { buildPostingHref } from "./view.ts";

	interface Props {
		data: SavedPageData;
	}

	let { data }: Props = $props();
</script>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Saved"
		description="Your saved internships and named searches. Named searches rerun against current postings."
	>
		<Button href="/student/postings" variant="outline">Explore internships</Button>
	</PageHeader>

	<section aria-labelledby="saved-bookmarks-heading" class="flex flex-col gap-4">
		<h2 id="saved-bookmarks-heading" class="text-lg font-semibold text-foreground">
			Bookmarks
		</h2>

		{#if !data.bookmarks.ok}
			<FeedbackState
				kind="error"
				title="We could not load your saved bookmarks"
				description={data.bookmarks.message}
				href="/student/saved"
				actionLabel="Try again"
			/>
		{:else}
			{#if data.bookmarks.value.available.length === 0}
				<FeedbackState
					kind="empty"
					title="No available bookmarks"
					description="Save internships from Explore internships to reopen them here."
					href="/student/postings"
					actionLabel="Explore internships"
				/>
			{:else}
				<div class="flex flex-col gap-3">
					<p class="text-sm text-muted-foreground">
						{data.bookmarks.value.available.length}
						{data.bookmarks.value.available.length === 1 ? "available bookmark" : "available bookmarks"}
					</p>
					<div class="grid gap-3 md:grid-cols-2">
						{#each data.bookmarks.value.available as posting (posting.slug)}
							<PostingCard
								bookmarkAction="?/removeBookmark"
								bookmarkMode="remove"
								href={buildPostingHref(posting.slug)}
								{posting}
							/>
						{/each}
					</div>
				</div>
			{/if}

			{#if data.bookmarks.value.unavailable.length > 0}
				<div class="flex flex-col gap-3">
					<h3 class="text-base font-semibold text-foreground">
						Unavailable {data.bookmarks.value.unavailable.length === 1 ? "bookmark" : "bookmarks"}
					</h3>
					<ul class="flex flex-col gap-2">
						{#each data.bookmarks.value.unavailable as bookmark (bookmark.postingSlug)}
							<li class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
								<div class="min-w-0">
									{#if bookmark.title && bookmark.companyName}
										<p class="text-[17px] leading-snug font-semibold text-foreground">
											{bookmark.title}
										</p>
										<p class="mt-0.5 text-sm text-muted-foreground">
											{bookmark.companyName}
										</p>
										<p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
											{#if bookmark.location}
												<span class="inline-flex items-center gap-1">
													<HugeiconsIcon icon={MapPinIcon} class="size-3.5" aria-hidden="true" />
													{bookmark.location}
												</span>
											{/if}
										</p>
									{:else}
										<p class="text-sm font-medium text-foreground">
											Unavailable internship
										</p>
										<p class="mt-0.5 text-sm text-muted-foreground">
											This posting is no longer available.
										</p>
									{/if}
								</div>
								<div class="flex items-center gap-2">
									<Badge variant="outline">{bookmark.reason}</Badge>
									<BookmarkButton
										action="?/removeBookmark"
										mode="remove"
										postingId={bookmark.postingSlug}
										saved={true}
									/>
								</div>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		{/if}
	</section>

	<section aria-labelledby="saved-searches-heading" class="flex flex-col gap-4">
		<h2 id="saved-searches-heading" class="text-lg font-semibold text-foreground">
			Saved searches
		</h2>

		{#if !data.searches.ok}
			<FeedbackState
				kind="error"
				title="We could not load your saved searches"
				description={data.searches.message}
				href="/student/saved"
				actionLabel="Try again"
			/>
		{:else if data.searches.value.length === 0}
			<FeedbackState
				kind="empty"
				title="No saved searches yet"
				description="Set filters on Explore internships and choose Save this search to keep them."
				href="/student/postings"
				actionLabel="Explore internships"
			/>
		{:else}
			<div class="flex flex-col gap-3">
				{#each data.searches.value as search (search.key)}
					<SavedSearchItem facets={data.facets} {search} />
				{/each}
			</div>
		{/if}
	</section>
</div>
