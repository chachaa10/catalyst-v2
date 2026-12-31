<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import SlidersHorizontalIcon from "@hugeicons/core-free-icons/SlidersHorizontalIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { createVirtualizer } from "@tanstack/svelte-virtual";
	import { goto } from "$app/navigation";
	import { navigating, page } from "$app/state";
	import { untrack } from "svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Skeleton } from "#lib/components/ui/skeleton/index.js";
	import { settle } from "#lib/settle.ts";

	import type { DiscoveredPosting } from "@catalyst-v2/core/internships";

	import { discoveredPostingWithCopy } from '#lib/features/student/recruitment/shared/application-copy.ts';
import type { DiscoveredPostingView } from '#lib/features/student/recruitment/shared/application-copy.ts';

	import type { ExplorePostingsData } from "./types.ts";
	import { isPostingsFeedPayload } from "./types.ts";
	import CriteriaFields from "./criteria-fields.svelte";
	import PostingCard from "./posting-card.svelte";
	import PostingDetail from "./posting-detail.svelte";
	import PostingDetailSkeleton from "./posting-detail-skeleton.svelte";
	import {
		activeSecondaryFilterCount,
		buildCompanyHref,
		buildPostingHref,
		buildPostingsHref,
		buildPostingsQuery,
		criteriaFromQuery,
		hasActiveSearch,
		sortOptions
	} from "./view.ts";

	interface Props {
		data: ExplorePostingsData;
	}

	let { data }: Props = $props();

	const activeTab = $derived(data.result.activeTab === "recommended" ? "recommended" : "all");
	const criteria = $derived(criteriaFromQuery(data.query, activeTab));
	const criteriaKey = $derived(JSON.stringify(criteria));
	const activeCount = $derived(activeSecondaryFilterCount(criteria));
	const anySearch = $derived(hasActiveSearch(criteria));
	const defaultTab = $derived(data.result.defaultTab);

	const sortLabel = $derived(
		sortOptions.find((option) => option.value === criteria.sort)?.label ?? "Best match"
	);

	const pageSize = untrack(() => data.result.pageSize);
	const startPage = untrack(() => data.result.page);

	let queryText = $state(untrack(() => data.query.q));
	let locationText = $state(untrack(() => data.query.location));
	let sortValue = $state(untrack(() => data.query.sort));
	let filtersOpen = $state(untrack(() => activeCount > 0));
	let loadedItems = $state<DiscoveredPosting[]>(untrack(() => [...data.result.items]));
	let currentPage = $state(untrack(() => data.result.page));
	let pageCount = $state(untrack(() => data.result.pageCount));
	let totalCount = $state(untrack(() => data.result.resultCount));
	let selected = $state<DiscoveredPostingView | null>(untrack(() => data.selected));
	let loadingMore = $state(false);
	let loadError = $state("");
	let listElement = $state<HTMLDivElement | null>(null);

	$effect(() => {
		queryText = data.query.q;
		locationText = data.query.location;
		sortValue = data.query.sort;
	});

	const hasNextPage = $derived(currentPage < pageCount);
	const itemCount = $derived(loadedItems.length + 1);

	const resultSummary = $derived.by(() => {
		if (totalCount === 0) {
			return "No results";
		}

		if (loadedItems.length >= totalCount) {
			return `${totalCount} ${totalCount === 1 ? "posting" : "postings"}`;
		}

		return `Showing ${loadedItems.length} of ${totalCount} ${totalCount === 1 ? "posting" : "postings"}`;
	});

	const virtualizer = createVirtualizer<HTMLDivElement, HTMLDivElement>({
		count: untrack(() => itemCount),
		getScrollElement: () => listElement,
		estimateSize: (index) => (index >= loadedItems.length ? 68 : 158),
		getItemKey: (index) => loadedItems[index]?.slug ?? "feed-footer",
		overscan: 4
	});

	const virtualRows = $derived($virtualizer.getVirtualItems());
	const virtualSize = $derived($virtualizer.getTotalSize());
	let optionsSignature = "";

	$effect(() => {
		const count = itemCount;
		const element = listElement;
		const signature = `${count}:${element === null ? "none" : "ready"}`;

		if (signature === optionsSignature) {
			return;
		}

		optionsSignature = signature;
		$virtualizer.setOptions({
			count,
			getScrollElement: () => element,
			estimateSize: (index) => (index >= loadedItems.length ? 68 : 158),
			getItemKey: (index) => loadedItems[index]?.slug ?? "feed-footer"
		});
	});

	const measureRow = (node: HTMLDivElement) => {
		$virtualizer.measureElement(node);
	};

	const loadNextPage = async () => {
		if (loadingMore || !hasNextPage || loadError !== "") {
			return;
		}

		const nextPage = currentPage + 1;

		const query = buildPostingsQuery({
			...criteria,
			page: nextPage,
			posting: null,
			savedSearch: data.query.savedSearch
		});

		loadingMore = true;

		const outcome = await settle(async () => {
			const response = await fetch(`/student/postings/feed?${query}`, {
				headers: { accept: "application/json" }
			});

			if (!response.ok) {
				throw new Error("Could not load more internships.");
			}

			return await response.json();
		});

		loadingMore = false;

		if (!outcome.ok || !isPostingsFeedPayload(outcome.value)) {
			loadError = "Could not load more internships. Try again.";

			return;
		}

		const {result} = outcome.value;
		const {page: resultPage, pageCount: count, resultCount, items} = result;

		if (resultPage <= currentPage) {
			currentPage = resultPage;
			pageCount = count;
			totalCount = resultCount;

			return;
		}

		const known = new Set(loadedItems.map((item) => item.slug));
		loadedItems = [
			...loadedItems,
			...items.filter((item) => !known.has(item.slug))
		];
		currentPage = resultPage;
		pageCount = count;
		totalCount = resultCount;
	};

	$effect(() => {
		const rows = $virtualizer.getVirtualItems();
		const last = rows.at(-1);

		if (last === undefined || last.index < loadedItems.length) {
			return;
		}

		if (!hasNextPage || loadingMore || loadError !== "") {
			return;
		}

		void loadNextPage();
	});

	const isNavigating = $derived(
		navigating.to !== null &&
			navigating.to.url.pathname.startsWith("/student/postings")
	);

	const isSelectingPosting = $derived.by(() => {
		const target = navigating.to;

		if (target === null || target.url.pathname !== page.url.pathname) {
			return false;
		}

		const currentParams = new URLSearchParams(page.url.search);
		const targetParams = new URLSearchParams(target.url.search);
		currentParams.delete("posting");
		targetParams.delete("posting");

		return currentParams.toString() === targetParams.toString();
	});

	const isOpeningPosting = $derived(
		navigating.to !== null &&
			/^\/student\/postings\/[^/]+\/?$/u.test(navigating.to.url.pathname)
	);

	const clearHref = $derived(
		buildPostingsHref({
			tab: activeTab
		})
	);

	const listingReturnTo = $derived(`${page.url.pathname}${page.url.search}`);

	const selectPosting = (slug: string, index: number) => {
		const posting = loadedItems[index];

		if (posting === undefined || posting.slug !== slug) {
			return;
		}

		selected = discoveredPostingWithCopy(posting);

		const href = buildPostingsHref({
			...criteria,
			page: 1,
			posting: slug,
			savedSearch: data.query.savedSearch
		});

		void goto(resolve(toAppPath(href)), {
			shallow: true,
			replace: true,
			reset: false
		});
	};

	const selectedIndex = $derived.by(() => {
		if (selected === null) {
			return -1;
		}

		const {slug} = selected;

		return loadedItems.findIndex((item) => item.slug === slug);
	});

	const selectedPage = $derived(
		selectedIndex >= 0
			? startPage + Math.floor(selectedIndex / pageSize)
			: currentPage
	);

	const fullHrefFor = (slug: string, pageNumber: number) =>
		buildPostingHref(
			slug,
			buildPostingsQuery({
				...criteria,
				page: pageNumber,
				posting: slug,
				savedSearch: data.query.savedSearch
			})
		);

	const openFullHref = $derived(
		selected === null ? null : fullHrefFor(selected.slug, selectedPage)
	);

	const handleSortChange = (value: string) => {
		const nextSort = sortOptions.find((option) => option.value === value)?.value;

		if (nextSort === undefined) {
			return;
		}

		sortValue = nextSort;
		void goto(
			resolve(toAppPath(buildPostingsHref({
				...criteria,
				page: 1,
				posting: null,
				savedSearch: data.query.savedSearch,
				sort: nextSort
			}))),
			{ replace: true, reset: false }
		);
	};
</script>

<section class="flex flex-col gap-4">
	<div class="rounded-xl border border-border bg-card p-3 shadow-sm">
		<form method="GET" action="/student/postings" novalidate class="flex flex-col gap-3">
			<input type="hidden" name="tab" value={activeTab} />
			<input type="hidden" name="sort" value={criteria.sort} />
			<input type="hidden" name="schedule" value={criteria.schedule} />
			<input type="hidden" name="startFrom" value={criteria.startFrom} />
			<input type="hidden" name="startTo" value={criteria.startTo} />
			{#if !filtersOpen}
				<input type="hidden" name="program" value={criteria.program} />
				<input type="hidden" name="industry" value={criteria.industry} />
				<input type="hidden" name="allowance" value={criteria.allowance} />
				<input type="hidden" name="closing" value={criteria.closing} />
				<input type="hidden" name="eligibility" value={criteria.eligibility} />
				{#each criteria.skills as skill (skill)}
					<input type="hidden" name="skills" value={skill} />
				{/each}
			{/if}
			{#if data.query.savedSearch}
				<input type="hidden" name="savedSearch" value={data.query.savedSearch} />
			{/if}

			<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)_minmax(0,0.55fr)_auto_auto] lg:items-end">
				<FormField id="postings-q" label="Role, skill or company" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="q"
							bind:value={queryText}
							placeholder="Job title, skill or company"
							class="h-9"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField id="postings-location" label="City or municipality" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="location"
							bind:value={locationText}
							placeholder="City or municipality"
							class="h-9"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				<FormField id="postings-sort" label="Sort by">
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Select.Root
							type="single"
							bind:value={sortValue}
							items={[...sortOptions]}
							onValueChange={handleSortChange}
						>
							<Select.Trigger
								{id}
								class="min-h-9 w-full"
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							>
								<Select.Value placeholder="Best match" />
							</Select.Trigger>
							<Select.Content>
								<Select.Group>
									{#each sortOptions as option (option.value)}
										<Select.Item value={option.value} label={option.label}>
											{option.label}
										</Select.Item>
									{/each}
								</Select.Group>
							</Select.Content>
						</Select.Root>
					{/snippet}
				</FormField>
				<Button type="submit" class="h-9 px-4">Search</Button>
				<Button
					type="button"
					variant="outline"
					class="h-9"
					aria-expanded={filtersOpen}
					aria-controls="postings-more-filters"
					onclick={() => (filtersOpen = !filtersOpen)}
				>
					<HugeiconsIcon icon={SlidersHorizontalIcon} class="size-4" aria-hidden="true" />
					More filters
					{#if activeCount > 0}
						<span class="rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] leading-none font-medium text-primary">
							{activeCount}
						</span>
					{/if}
				</Button>
			</div>

			{#if filtersOpen}
				<div id="postings-more-filters" class="border-t border-border pt-4">
					{#key criteriaKey}
						<CriteriaFields
							{criteria}
							facets={data.result.facets}
							idPrefix="postings-filters"
						/>
					{/key}
					<div class="mt-4 flex flex-wrap items-center justify-end gap-2">
						{#if activeCount > 0 || anySearch}
							<Button href={clearHref} variant="outline" class="h-9">Clear all</Button>
						{/if}
						<Button type="submit" class="h-9">Apply filters</Button>
					</div>
				</div>
			{/if}
		</form>
	</div>

	{#if !data.result.profileSufficient}
		<div
			role="note"
			class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/15 bg-primary/5 px-4 py-3"
		>
			<p class="text-sm leading-6 text-muted-foreground">
				<span class="font-medium text-foreground">Showing all internships by default.</span>
				Add your program and skills or preferred locations so recommendations can rank the best matches.
			</p>
			<Button href="/student/profile" variant="outline" size="sm" class="min-h-8">
				Complete your profile
			</Button>
		</div>
	{/if}

	{#if isOpeningPosting}
		<div class="max-w-4xl rounded-xl border border-border bg-card shadow-sm">
			<PostingDetailSkeleton />
		</div>
	{:else if isNavigating && !isSelectingPosting}
		<div class="grid gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]" aria-hidden="true">
			<div class="flex flex-col gap-3">
				{#each Array(4) as _, index (index)}
					<div class="rounded-xl border border-border bg-card p-4 shadow-sm">
						<div class="flex items-start gap-3">
							<Skeleton class="size-11 rounded-[10px]" />
							<div class="flex flex-1 flex-col gap-2">
								<Skeleton class="h-4 w-2/3" />
								<Skeleton class="h-3 w-1/2" />
								<Skeleton class="h-3 w-2/5" />
							</div>
						</div>
					</div>
				{/each}
			</div>
			<div class="hidden flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm lg:flex">
				<Skeleton class="size-14 rounded-[10px]" />
				<Skeleton class="h-6 w-3/4" />
				<Skeleton class="h-4 w-1/2" />
				<Skeleton class="mt-4 h-3 w-full" />
				<Skeleton class="h-3 w-5/6" />
				<Skeleton class="h-3 w-2/3" />
			</div>
		</div>
	{:else if data.result.resultCount === 0}
		<FeedbackState
			kind="empty"
			title="No internships match these filters"
			description="Try a different keyword, location or filter."
			href={clearHref}
			actionLabel="Clear search and filters"
		/>
	{:else}
		<div class="grid gap-4 lg:h-[calc(100dvh-22rem)] lg:min-h-[26rem] lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
			<section aria-label="Internship results" class="flex min-h-0 min-w-0 flex-col gap-3">
				<h2 class="sr-only">Internship results</h2>
				<div class="flex flex-wrap items-center justify-between gap-2 px-0.5">
					<p class="text-xs font-medium text-muted-foreground">{resultSummary}</p>
					{#if activeTab === "recommended" && defaultTab === "recommended"}
						<p class="text-xs text-muted-foreground">Recommended first</p>
					{:else}
						<p class="text-xs text-muted-foreground">{sortLabel}</p>
					{/if}
				</div>

				<div
					bind:this={listElement}
					class="h-[calc(100dvh-10rem)] min-h-[22rem] max-h-[44rem] overflow-y-auto overscroll-contain pr-1 lg:h-auto lg:max-h-none lg:min-h-0 lg:flex-1"
				>
					<div class="relative w-full" style="height: {virtualSize}px">
						{#each virtualRows as row (row.key)}
							{@const posting = loadedItems[row.index]}
							<div
								data-index={row.index}
								use:measureRow
								class="absolute top-0 left-0 w-full pb-2.5"
								style="transform: translateY({row.start}px)"
							>
								{#if posting}
									<PostingCard
										bookmarkAction="?/toggleBookmark"
										href={fullHrefFor(posting.slug, startPage + Math.floor(row.index / pageSize))}
										onSelect={(slug) => selectPosting(slug, row.index)}
										{posting}
										returnTo={listingReturnTo}
										selected={selected?.slug === posting.slug}
									/>
								{:else if loadingMore}
									<div role="status">
										<div class="rounded-xl border border-border bg-card p-4 shadow-sm" aria-hidden="true">
											<div class="flex items-start gap-3">
												<Skeleton class="size-11 rounded-[10px]" />
												<div class="flex flex-1 flex-col gap-2">
													<Skeleton class="h-4 w-2/3" />
													<Skeleton class="h-3 w-1/2" />
													<Skeleton class="h-3 w-2/5" />
												</div>
											</div>
										</div>
										<span class="sr-only">Loading more internships</span>
									</div>
								{:else if loadError !== ""}
									<div
										class="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-4 text-center shadow-sm"
										role="alert"
									>
										<p class="text-sm text-muted-foreground">{loadError}</p>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onclick={() => {
												loadError = "";
												void loadNextPage();
											}}
										>
											Try again
										</Button>
									</div>
								{:else if hasNextPage}
									<div class="flex items-center justify-center rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
										Scroll for more internships
									</div>
								{:else}
									<p class="py-2 text-center text-xs text-muted-foreground">
										All {totalCount} {totalCount === 1 ? "posting" : "postings"} loaded.
									</p>
								{/if}
							</div>
						{/each}
					</div>
				</div>
			</section>

			<aside aria-label="Selected internship" class="hidden min-h-0 min-w-0 lg:block">
				{#if selected}
					<div
						class="h-full overflow-y-auto rounded-xl border border-border bg-card shadow-sm"
					>
						<PostingDetail
							backHref={null}
							bookmarkAction="?/toggleBookmark"
							bookmarkMode="toggle"
							companyHref={buildCompanyHref(selected.company.slug)}
							mode="split"
							openFullHref={openFullHref}
							posting={selected}
							returnTo={listingReturnTo}
						/>
					</div>
				{:else}
					<div class="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
						Select an internship to see its details.
					</div>
				{/if}
			</aside>
		</div>
	{/if}
</section>
