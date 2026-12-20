<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterInput from "#lib/admin/components/filter-input.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import Book01Icon from "@hugeicons/core-free-icons/Book01Icon";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import FileTextIcon from "@hugeicons/core-free-icons/FileTextIcon";
	import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
	import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";
	import UserCogIcon from "@hugeicons/core-free-icons/UserCogIcon";
	import UserIcon from "@hugeicons/core-free-icons/UserIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import {
		reportDetailCell,
		reportDetailView,
	} from "#lib/admin/reports-presentation.ts";
	import type { IndexedReportRow } from "#lib/admin/reports-presentation.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const view = $derived(reportDetailView(data));

	let selectedTerm = $derived(data.term);
	let selectedProgram = $derived(data.program);
	let selectedStatus = $derived(data.status);
</script>

<svelte:head>
	<title>{view.title} · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.ok && data.definition}
		<PageHeader title={view.title} description={view.description}>
			<Button href="/admin/reports" variant="outline">
				<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4 rtl:-scale-x-100" aria-hidden="true" />
				All reports
			</Button>
			<Button href={view.exportHref} variant="outline" download="">
				<HugeiconsIcon icon={Download01Icon} class="size-4" aria-hidden="true" />
				Export CSV
			</Button>
		</PageHeader>

		<FilterBar
			hasActiveFilters={view.hasActiveFilters}
		>
			{#if view.filters.includes("term")}
				<FilterSelect
					name="term"
					label="Term"
					icon={Calendar01Icon}
					options={view.options.termOptions}
					bind:value={selectedTerm}
					triggerId="term"
				/>
			{/if}
			{#if view.filters.includes("program")}
				<FilterSelect
					name="program"
					label="Program"
					icon={GraduationCapIcon}
					options={view.options.programOptions}
					bind:value={selectedProgram}
					triggerId="program"
				/>
			{/if}
			{#if view.filters.includes("status")}
				<FilterSelect
					name="status"
					label="Status"
					icon={Tag01Icon}
					options={view.options.statusOptions}
					bind:value={selectedStatus}
					triggerId="status"
				/>
			{/if}
			{#if view.filters.includes("adviser")}
				<FilterInput name="adviser" label="Adviser ID" icon={UserIcon} value={data.adviser} />
			{/if}
			{#if view.filters.includes("company")}
				<FilterInput name="company" label="Company ID" icon={Building02Icon} value={data.company} />
			{/if}
			{#if view.filters.includes("sectionCourse")}
				<FilterInput
					name="sectionCourse"
					label="Section course ID"
					icon={Book01Icon}
					value={data.sectionCourse}
				/>
			{/if}
			{#if view.filters.includes("company_manager")}
				<FilterInput
					name="company_manager"
					label="Company manager ID"
					icon={UserCogIcon}
					value={data.company_manager}
				/>
			{/if}
			{#if view.filters.includes("from")}
				<FilterInput name="from" label="From" icon={Calendar01Icon} type="date" value={data.from} />
			{/if}
			{#if view.filters.includes("to")}
				<FilterInput name="to" label="To" icon={Calendar01Icon} type="date" value={data.to} />
			{/if}
		</FilterBar>

		<div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
			<span class="inline-flex items-center gap-2 tabular-nums">
				<HugeiconsIcon icon={FileTextIcon} class="size-4 text-primary" aria-hidden="true" />
				{view.rowCountLabel}
			</span>
			<span class="inline-flex items-center gap-2 tabular-nums">
				<HugeiconsIcon icon={Clock01Icon} class="size-4 text-primary" aria-hidden="true" />
				Updated {view.updatedLabel}
			</span>
		</div>

		{#if view.reportRows.length === 0}
			<FeedbackState
				kind="empty"
				title="No rows in this report"
				description="Try a different filter."
			/>
		{:else}
			{#snippet reportCell(row: IndexedReportRow, columnId: string)}
				<span class="tabular-nums">{reportDetailCell(row, columnId, data.definition)}</span>
			{/snippet}

			<FlexibleTable
				rows={view.reportRows}
				columns={view.columns}
				rowKey={(row: IndexedReportRow) => String(row.__index)}
				cell={reportCell}
				label={view.title}
				manual
			/>
		{/if}

		{#if data.page.pageCount > 1}
			<div class="flex flex-wrap items-center gap-3">
				{#if view.previousHref}
					<Button href={view.previousHref} variant="outline">Previous</Button>
				{/if}
				<span class="text-sm text-muted-foreground tabular-nums">
					Page {data.page.page} of {data.page.pageCount}
				</span>
				{#if view.nextHref}
					<Button href={view.nextHref} variant="outline">Next</Button>
				{/if}
			</div>
		{/if}
	{:else}
		<FeedbackState
			kind="error"
			title="Report did not load"
			description={data.errorMessage || "Report not found."}
			href="/admin/reports"
			actionLabel="All reports"
		/>
	{/if}
</div>
