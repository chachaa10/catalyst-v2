<script lang="ts">
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { resolve } from "$app/paths";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/features/student/components/page-header.svelte";
	import { cn } from "#lib/utils.js";

	import type { DiscoveryTab } from "@catalyst-v2/core/internships";

	import CompaniesDirectory from "./companies-directory.svelte";
	import PostingsExplorer from "./postings-explorer.svelte";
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

<div class="flex flex-col gap-5">
	<PageHeader
		title="Explore internships"
		description="Browse verified companies, compare onsite openings and save roles that fit your plans."
	/>

	<nav aria-label="Internship views" class="flex flex-wrap items-center gap-1 border-b border-border">
		{#each postingTabOptions as tab (tab.value)}
			<a
				href={resolve(toAppPath(tabHref(tab.value)))}
				aria-current={activeTab === tab.value ? "page" : undefined}
				class={cn(
					"-mb-px inline-flex h-10 items-center border-b-2 px-3 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
					activeTab === tab.value
						? "border-primary font-semibold text-foreground"
						: "border-transparent text-muted-foreground hover:text-foreground"
				)}
			>
				{tab.label}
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
		<PostingsExplorer {data} />
	{/if}
</div>
