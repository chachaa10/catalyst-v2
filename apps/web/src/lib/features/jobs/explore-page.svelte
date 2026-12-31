<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import { cn } from "#lib/utils.js";

	import type { DiscoveryTab } from "@catalyst-v2/core/internships";

	import CompaniesDirectory from "./companies-directory.svelte";
	import PostingsExplorer from "./postings-explorer.svelte";
	import SaveSearchForm from "./save-search-form.svelte";
	import type { ExplorePageData } from "./types.ts";
	import {
		buildPostingsHref,
		criteriaFromQuery,
		postingTabOptions
	} from "./view.ts";

	interface Props {
		data: ExplorePageData;
	}

	let { data }: Props = $props();

	const activeTab = $derived.by<DiscoveryTab>(() => {
		if (data.kind === "postings") {
			return data.result.activeTab;
		}

		if (data.kind === "companies") {
			return "companies";
		}

		return data.query.tab ?? "recommended";
	});

	const headerDescription = $derived.by(() => {
		if (data.kind === "postings") {
			const count = data.result.resultCount;
			const noun = count === 1 ? "posting" : "postings";
			const location = data.query.location.trim();

			return location.length > 0
				? `${count} matching ${noun} in ${location} · Verified companies`
				: `${count} matching ${noun} · Verified companies · Onsite internships`;
		}

		if (data.kind === "companies") {
			const count = data.result.total;
			const noun = count === 1 ? "company" : "companies";

			return `${count} verified ${noun} · Search by company, industry or location`;
		}

		return "Browse verified companies, compare onsite openings and save roles that fit your plans.";
	});

	const postingsCriteria = $derived(
		data.kind === "postings"
			? criteriaFromQuery(
					data.query,
					data.result.activeTab === "recommended" ? "recommended" : "all"
				)
			: null
	);

	const activeTabCount = $derived.by(() => {
		if (data.kind === "postings") {
			return data.result.resultCount;
		}

		if (data.kind === "companies") {
			return data.result.total;
		}

		return null;
	});

	const postingsKey = $derived(
		data.kind === "postings" && postingsCriteria !== null
			? JSON.stringify({
					...postingsCriteria,
					page: data.query.page,
					savedSearch: data.query.savedSearch
				})
			: ""
	);

	const tabCountFor = (tab: DiscoveryTab) =>
		activeTab === tab ? activeTabCount : null;

	const tabHref = (tab: DiscoveryTab) => {
		if (data.kind === "error") {
			return buildPostingsHref({ tab });
		}

		if (data.kind === "companies") {
			return buildPostingsHref({
				...criteriaFromQuery(data.query, "all"),
				page: 1,
				posting: null,
				savedSearch: null,
				tab
			});
		}

		return buildPostingsHref({
			...criteriaFromQuery(data.query, data.result.activeTab),
			page: 1,
			posting: null,
			savedSearch: tab === "companies" ? null : data.query.savedSearch,
			tab
		});
	};
</script>

<div class="flex flex-col gap-4">
	<div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
		<div class="min-w-0">
			<h1 class="text-[30px] leading-9 font-semibold tracking-[-0.025em] text-foreground">
				Explore internships
			</h1>
			<p class="mt-1 max-w-3xl text-sm leading-5 text-muted-foreground">
				{headerDescription}
			</p>
		</div>
		{#if data.kind === "postings" && postingsCriteria}
			<div class="flex flex-wrap items-center gap-2">
				{#key `${JSON.stringify(postingsCriteria)}:${data.query.savedSearch ?? ""}`}
					<SaveSearchForm
						activeSavedSearch={data.result.activeSavedSearch}
						criteria={postingsCriteria}
						savedSearchParam={data.query.savedSearch}
					/>
				{/key}
			</div>
		{/if}
	</div>

	<nav aria-label="Internship views" class="flex flex-wrap items-center gap-x-6 border-b border-border">
		{#each postingTabOptions as tab (tab.value)}
			{@const count = tabCountFor(tab.value)}
			<a
				href={resolve(toAppPath(tabHref(tab.value)))}
				aria-current={activeTab === tab.value ? "page" : undefined}
				class={cn(
					"-mb-px inline-flex h-9 items-center gap-2 border-b-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
					activeTab === tab.value
						? "border-primary font-semibold text-foreground"
						: "border-transparent font-medium text-muted-foreground hover:border-border hover:text-foreground"
				)}
			>
				{tab.label}
				{#if count !== null}
					<span
						class={cn(
							"rounded-full px-2 py-0.5 text-[11px] leading-none font-medium",
							activeTab === tab.value
								? "bg-primary/10 text-primary"
								: "bg-muted text-muted-foreground"
						)}
					>
						{count}
					</span>
				{/if}
			</a>
		{/each}
	</nav>

	{#if data.kind === "error"}
		<FeedbackState
			kind="error"
			title="We could not load internships"
			description={data.message}
			href={buildPostingsHref({ ...data.query, tab: data.query.tab ?? "all" })}
			actionLabel="Try again"
		/>
	{:else if data.kind === "companies"}
		<CompaniesDirectory {data} />
	{:else}
		{#key postingsKey}
			<PostingsExplorer {data} />
		{/key}
	{/if}
</div>
