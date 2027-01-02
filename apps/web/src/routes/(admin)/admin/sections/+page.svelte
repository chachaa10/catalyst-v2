<script lang="ts">
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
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
		sectionListCell,
		sectionListColumns,
		sectionListFilterValues,
		sectionListResultLabel,
		sectionListView,
		syncSectionListFilterValues,
	} from "#lib/features/admin/sections-presentation.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	const view = $derived(sectionListView({ ...data, ...loaded }));

	let selectedFilters = $state(untrack(() => sectionListFilterValues(data)));

	$effect(() => {
		const next = sectionListFilterValues(data);
		untrack(() => {
			selectedFilters = syncSectionListFilterValues(selectedFilters, next);
		});
	});

	type SectionRow = (typeof loaded.page.rows)[number];
</script>

<svelte:head>
	<title>Sections · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader title="Sections" description="Class sections by program and term. Open a section to see its courses and students.">
		<Button href="/admin/sections/new" class="min-h-11">
			<HugeiconsIcon icon={Add01Icon} data-icon="inline-start" aria-hidden="true" />
			New section
		</Button>
	</PageHeader>

	<FilterBar
		search={data.search}
		searchLabel="Search sections (optional)"
		searchPlaceholder="Search sections…"
		status={data.archive}
		statuses={view.archiveOptions}
		hasActiveFilters={view.hasActiveFilters}
	>
		<FilterSelect
			name="term"
			label="Term"
			icon={Calendar01Icon}
			options={view.termOptions}
			bind:value={selectedFilters.termCode}
		/>
		<FilterSelect
			name="program"
			label="Program"
			icon={GraduationCapIcon}
			options={view.programOptions}
			bind:value={selectedFilters.programCode}
		/>
	</FilterBar>

	{#if loaded.sections.ok}
		{#if loaded.page.rows.length === 0}
			<FeedbackState kind="empty" title="No sections match" description="Try a different search, or create a new section." />
		{:else}
			<DataTable
				rows={loaded.page.rows}
				columns={sectionListColumns}
				rowKey={(section: SectionRow) => section.id}
				{cell}
				label="Sections"
				resultLabel={sectionListResultLabel(loaded.page.total)}
				manual
				statusColumn="status"
			/>

			{#snippet cell(section: SectionRow, columnId: string)}
				{@const display = sectionListCell(section, columnId)}
				{#if display.kind === "link"}
					<a
						class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
						href={resolve(toAppPath(display.href))}
					>
						{display.text}
					</a>
				{:else if display.kind === "badge"}
					<StatusBadge label={display.label} tone={display.tone} />
				{:else if display.kind === "numeric"}
					<span class="tabular-nums">{display.text}</span>
				{:else if display.kind === "text"}
					{display.text}
				{/if}
			{/snippet}
		{/if}

		<Pager basePath="/admin/sections" search={data.search} status={data.archive} params={{ term: data.termCode, program: data.programCode }} page={loaded.page.page} pageCount={loaded.page.pageCount} size={loaded.page.size} />
	{:else}
		<FeedbackState kind="error" title="Sections did not load" description={loaded.sections.message} href="/admin/sections" actionLabel="Retry" />
	{/if}
</div>
