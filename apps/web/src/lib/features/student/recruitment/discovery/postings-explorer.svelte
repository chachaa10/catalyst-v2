<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import SlidersHorizontalIcon from "@hugeicons/core-free-icons/SlidersHorizontalIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { goto } from "$app/navigation";
	import { navigating, page } from "$app/state";
	import { untrack } from "svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Skeleton } from "#lib/components/ui/skeleton/index.js";


	import type { ExplorePostingsData } from "./types.ts";
	import CriteriaFields from "./criteria-fields.svelte";
	import PostingCard from "./posting-card.svelte";
	import PostingDetail from "./posting-detail.svelte";
	import SaveSearchForm from "./save-search-form.svelte";
	import {
		activeSecondaryFilterCount,
		buildCompanyHref,
		buildPostingHref,
		buildPostingsHref,
		buildPostingsQuery,
		criteriaFromQuery,
		hasActiveSearch,
		pageRangeLabel,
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

	let queryText = $state(untrack(() => data.query.q));
	let locationText = $state(untrack(() => data.query.location));
	let sortValue = $state(untrack(() => data.query.sort));

	$effect(() => {
		queryText = data.query.q;
		locationText = data.query.location;
		sortValue = data.query.sort;
	});

	const isNavigating = $derived(
		navigating.to !== null &&
			navigating.to.url.pathname.startsWith("/student/postings")
	);

	const clearHref = $derived(
		buildPostingsHref({
			tab: activeTab
		})
	);

	const pageHref = (pageNumber: number) =>
		buildPostingsHref({
			...criteria,
			page: pageNumber,
			posting: null,
			savedSearch: data.query.savedSearch
		});

	const listingReturnTo = $derived(`${page.url.pathname}${page.url.search}`);

	const selectPosting = (slug: string) => {
		goto(
			resolve(toAppPath(buildPostingsHref({
				...criteria,
				page: data.result.page,
				posting: slug,
				savedSearch: data.query.savedSearch
			}))),
			{ replace: true, reset: false }
		);
	};

	const fullHrefFor = (slug: string) =>
		buildPostingHref(
			slug,
			buildPostingsQuery({
				...criteria,
				page: data.result.page,
				posting: slug,
				savedSearch: data.query.savedSearch
			})
		);

	const openFullHref = $derived(
		data.selected === null ? null : fullHrefFor(data.selected.slug)
	);

	const handleSortChange = (value: string) => {
		const nextSort = sortOptions.find((option) => option.value === value)?.value;

		if (nextSort === undefined) {
			return;
		}

		sortValue = nextSort;
		goto(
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
	<form
		method="GET"
		action="/student/postings"
		novalidate
		class="rounded-xl border border-border bg-card p-4"
	>
		<input type="hidden" name="tab" value={activeTab} />
		<input type="hidden" name="sort" value={criteria.sort} />
		<input type="hidden" name="program" value={criteria.program} />
		<input type="hidden" name="industry" value={criteria.industry} />
		<input type="hidden" name="allowance" value={criteria.allowance} />
		<input type="hidden" name="schedule" value={criteria.schedule} />
		<input type="hidden" name="closing" value={criteria.closing} />
		<input type="hidden" name="startFrom" value={criteria.startFrom} />
		<input type="hidden" name="startTo" value={criteria.startTo} />
		<input type="hidden" name="eligibility" value={criteria.eligibility} />
		{#each criteria.skills as skill (skill)}
			<input type="hidden" name="skills" value={skill} />
		{/each}
		{#if data.query.savedSearch}
			<input type="hidden" name="savedSearch" value={data.query.savedSearch} />
		{/if}

		<Field.FieldGroup class="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
			<Field.Field>
				<Field.FieldLabel for="postings-q">Role, skill or company (optional)</Field.FieldLabel>
				<Input
					id="postings-q"
					name="q"
					bind:value={queryText}
					placeholder="Job title, skill or company"
					class="h-10"
				/>
			</Field.Field>
			<Field.Field>
				<Field.FieldLabel for="postings-location">City or municipality (optional)</Field.FieldLabel>
				<Input
					id="postings-location"
					name="location"
					bind:value={locationText}
					placeholder="City or municipality"
					class="h-10"
				/>
			</Field.Field>
			<Button type="submit" class="min-h-10 px-5">
				<HugeiconsIcon icon={Search01Icon} data-icon="inline-start" aria-hidden="true" />
				Search
			</Button>
		</Field.FieldGroup>
	</form>

	<div class="flex flex-wrap items-center justify-end gap-3 border-b border-border pb-2">
		<div class="flex items-center gap-2">
			<label for="postings-sort" class="text-xs font-medium text-muted-foreground">
				Sort by
			</label>
			<Select.Root
				type="single"
				bind:value={sortValue}
				items={[...sortOptions]}
				onValueChange={handleSortChange}
			>
				<Select.Trigger id="postings-sort" size="sm" class="h-8">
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
		</div>
	</div>

	<div class="flex flex-wrap items-start gap-2">
		<details
			class="min-w-0 flex-1 rounded-xl border border-border bg-card"
			open={activeCount > 0}
		>
			<summary
				class="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-foreground outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden"
			>
				<HugeiconsIcon icon={SlidersHorizontalIcon} class="size-4" aria-hidden="true" />
				More filters
				{#if activeCount > 0}
					<Badge variant="secondary">{activeCount} active</Badge>
				{/if}
			</summary>
			<div class="border-t border-border p-4">
				<form method="GET" action="/student/postings" novalidate class="flex flex-col gap-4">
					<input type="hidden" name="tab" value={activeTab} />
					<input type="hidden" name="q" value={criteria.q} />
					<input type="hidden" name="location" value={criteria.location} />
					<input type="hidden" name="sort" value={criteria.sort} />
					{#if data.query.savedSearch}
						<input type="hidden" name="savedSearch" value={data.query.savedSearch} />
					{/if}
					{#key criteriaKey}
						<CriteriaFields
							{criteria}
							facets={data.result.facets}
							idPrefix="postings-filters"
						/>
					{/key}
					<div class="flex flex-wrap justify-end gap-2">
						<Button href={clearHref} variant="outline">Clear all</Button>
						<Button type="submit" class="min-h-10">Apply filters</Button>
					</div>
				</form>
			</div>
		</details>
		{#if activeCount > 0 || anySearch}
			<Button href={clearHref} variant="outline" class="min-h-10">Clear all</Button>
		{/if}
	</div>

	<div class="rounded-xl border border-border bg-card p-4">
		{#key `${criteriaKey}:${data.query.savedSearch ?? ""}`}
			<SaveSearchForm
				activeSavedSearch={data.result.activeSavedSearch}
				{criteria}
				savedSearchParam={data.query.savedSearch}
			/>
		{/key}
	</div>

	{#if !data.result.profileSufficient}
		<div
			role="note"
			class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3"
		>
			<p class="text-sm leading-6 text-muted-foreground">
				<span class="font-medium text-foreground">Showing all internships by default.</span>
				Add your program and skills or preferred locations so recommendations can rank the best matches.
			</p>
			<Button href="/student/profile" variant="outline" size="sm">Complete your profile</Button>
		</div>
	{/if}

	{#if isNavigating}
		<div class="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" aria-hidden="true">
			<div class="flex flex-col gap-3">
				{#each Array(4) as _, index (index)}
					<div class="rounded-xl border border-border bg-card p-4">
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
			<div class="hidden flex-col gap-3 rounded-xl border border-border bg-card p-6 lg:flex">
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
		<div class="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
			<section aria-label="Internship results" class="flex min-w-0 flex-col gap-3">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<p class="text-sm font-semibold text-foreground">
						{pageRangeLabel(
							data.result.page,
							data.result.pageCount,
							data.result.resultCount
						)}
					</p>
					{#if activeTab === "recommended" && defaultTab === "recommended"}
						<p class="text-xs text-muted-foreground">
							Eligible internships appear first. Match reasons use your profile facts.
						</p>
					{/if}
				</div>

				<div class="flex flex-col gap-3">
					{#each data.result.items as posting (posting.slug)}
						<PostingCard
							bookmarkAction="?/toggleBookmark"
							href={fullHrefFor(posting.slug)}
							onSelect={selectPosting}
							{posting}
							returnTo={listingReturnTo}
							selected={data.selected?.slug === posting.slug}
						/>
					{/each}
				</div>

				{#if data.result.pageCount > 1}
					<nav
						aria-label="Results pages"
						class="flex flex-wrap items-center justify-between gap-2 pt-1"
					>
						{#if data.result.page > 1}
							<Button href={pageHref(data.result.page - 1)} variant="outline" size="sm">
								Previous page
							</Button>
						{:else}
							<span></span>
						{/if}
						<p class="font-mono text-xs text-muted-foreground">
							Page {data.result.page} of {data.result.pageCount}
						</p>
						{#if data.result.page < data.result.pageCount}
							<Button href={pageHref(data.result.page + 1)} variant="outline" size="sm">
								Next page
							</Button>
						{/if}
					</nav>
				{/if}
			</section>

			<aside
				aria-label="Selected internship"
				class="hidden min-w-0 lg:block"
			>
				{#if data.selected}
					<div
						class="overflow-hidden rounded-xl border border-border bg-card lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto"
					>
						<PostingDetail
							backHref={null}
							bookmarkAction="?/toggleBookmark"
							bookmarkMode="toggle"
							companyHref={buildCompanyHref(data.selected.company.slug)}
							mode="split"
							openFullHref={openFullHref}
							posting={data.selected}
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
