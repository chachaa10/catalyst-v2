<script lang="ts">
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import ToggleOnIcon from "@hugeicons/core-free-icons/ToggleOnIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FilterBar from "#lib/components/shared/filter-bar.svelte";
	import FilterSelect from "#lib/components/shared/filter-select.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import Pager from "#lib/components/shared/pager.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import {
		termFilterValues,
		termListCell,
		termListColumns,
		termListResultLabel,
		termListView,
		syncTermFilterValues,
	} from "#lib/features/admin/terms-presentation.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	const view = $derived(termListView({ ...data, ...loaded }));

	let selectedFilters = $state(untrack(() => termFilterValues(data)));

	$effect(() => {
		const next = termFilterValues(data);
		untrack(() => {
			selectedFilters = syncTermFilterValues(selectedFilters, next);
		});
	});

	type TermRow = (typeof loaded.page.rows)[number];
</script>

<svelte:head>
	<title>Terms · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader title="Terms" description="School terms. Open a term to edit its dates and state.">
		<Button href="/admin/terms/new" class="min-h-11">
			<HugeiconsIcon icon={Add01Icon} data-icon="inline-start" aria-hidden="true" />
			New term
		</Button>
	</PageHeader>

	<FilterBar
		search={data.search}
		searchLabel="Search terms (optional)"
		searchPlaceholder="Search terms…"
		status={data.archive}
		statuses={view.archiveOptions}
		hasActiveFilters={view.hasActiveFilters}
	>
		<FilterSelect
			name="state"
			label="Term state"
			icon={ToggleOnIcon}
			options={view.stateOptions}
			bind:value={selectedFilters.state}
		/>
	</FilterBar>

	{#if loaded.terms.ok}
		{#if loaded.page.rows.length === 0}
			<FeedbackState kind="empty" title="No terms match" description="Try a different search, or create a new term." />
		{:else}
			<DataTable
				rows={loaded.page.rows}
				columns={termListColumns}
				rowKey={(term: TermRow) => term.id}
				{cell}
				label="Terms"
				resultLabel={termListResultLabel(loaded.page.total)}
				manual
				statusColumn="state"
			/>

			{#snippet cell(term: TermRow, columnId: string)}
				{@const display = termListCell(term, columnId)}
				{#if display.kind === "link"}
					<a
						class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
						href={resolve(toAppPath(display.href))}
					>
						{display.text}
					</a>
				{:else if display.kind === "badge"}
					<StatusBadge label={display.label} tone={display.tone} />
				{:else if display.kind === "tabular"}
					<span class="whitespace-nowrap tabular-nums">{display.text}</span>
				{:else if display.kind === "numeric"}
					<span class="tabular-nums">{display.text}</span>
				{:else if display.kind === "text"}
					{display.text}
				{/if}
			{/snippet}
		{/if}

		<Pager basePath="/admin/terms" search={data.search} status={data.archive} params={{ state: data.state }} page={loaded.page.page} pageCount={loaded.page.pageCount} size={loaded.page.size} />
	{:else}
		<FeedbackState kind="error" title="Terms did not load" description={loaded.terms.message} href="/admin/terms" actionLabel="Retry" />
	{/if}
</div>
