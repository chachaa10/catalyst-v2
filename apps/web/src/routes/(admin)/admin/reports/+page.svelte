<script lang="ts">
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
	import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import {
		ojtProgramCell,
		ojtProgramColumns,
		ojtTermCell,
		ojtTermColumns,
		reportFilterValues,
		reportListView,
		syncReportFilterValues,
	} from "#lib/admin/reports-presentation.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type ProgramRow = Extract<PageData["aggregate"], { ok: true }>["value"]["byProgram"][number];

	type TermRow = Extract<PageData["aggregate"], { ok: true }>["value"]["byTerm"][number];

	const view = $derived(reportListView(data));

	let selectedFilters = $state(untrack(() => reportFilterValues(data)));

	$effect(() => {
		const next = reportFilterValues(data);
		untrack(() => {
			selectedFilters = syncReportFilterValues(selectedFilters, next);
		});
	});
</script>

<svelte:head>
	<title>Reports · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Reports"
		description="OJT totals by term and program, with the standard report summaries below."
	>
		<Button variant="outline" href={view.exportHref} download="">
			<HugeiconsIcon icon={Download01Icon} class="size-4" aria-hidden="true" />
			Export OJT totals CSV
		</Button>
	</PageHeader>

	<FilterBar
		hasActiveFilters={view.hasActiveFilters}
	>
		<FilterSelect
			name="term"
			label="Term"
			icon={Calendar01Icon}
			options={view.options.termOptions}
			bind:value={selectedFilters.term}
			triggerId="term"
		/>
		<FilterSelect
			name="program"
			label="Program"
			icon={GraduationCapIcon}
			options={view.options.programOptions}
			bind:value={selectedFilters.program}
			triggerId="program"
		/>
		<FilterSelect
			name="status"
			label="Status"
			icon={Tag01Icon}
			options={view.options.statusOptions}
			bind:value={selectedFilters.status}
			triggerId="status"
		/>
	</FilterBar>

	{#if data.aggregate.ok}
		<section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="OJT totals">
			{#each view.overviewCards as card (card.key)}
				<div class="rounded-xl border border-border bg-card p-5 shadow-sm">
					<div class="flex items-start justify-between gap-3">
						<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{card.label}</p>
						<span class="grid size-9 shrink-0 place-items-center rounded-lg border {card.chip}" aria-hidden="true">
							<HugeiconsIcon icon={card.icon} class="size-4" />
						</span>
					</div>
					<p class="mt-2 text-2xl font-semibold tabular-nums">{card.value}</p>
				</div>
			{/each}
			<div class="flex items-center gap-2.5 rounded-xl border border-border bg-card px-5 py-4 shadow-sm sm:col-span-2 lg:col-span-4">
				<span class="grid size-8 shrink-0 place-items-center rounded-lg border border-state-info-ink/30 bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={Clock01Icon} class="size-4" />
				</span>
				<p class="text-sm text-muted-foreground tabular-nums">
					{view.recordedSummary}
				</p>
			</div>
		</section>

		<section aria-labelledby="aggregate-by-program-title">
			<h2 id="aggregate-by-program-title" class="text-base font-semibold">By program</h2>
			{#if data.aggregate.value.byProgram.length === 0}
				<div class="mt-3">
					<FeedbackState
						kind="empty"
						title="No program rows"
						description="No placements sit in the selected scope."
					/>
				</div>
			{:else}
				{#snippet programCell(row: ProgramRow, columnId: string)}
					{@const cell = ojtProgramCell(row, columnId)}
					<span class={cell.className}>{cell.text}</span>
				{/snippet}

				<div class="mt-3">
					<FlexibleTable
						rows={data.aggregate.value.byProgram}
						columns={ojtProgramColumns}
						rowKey={(row: ProgramRow) => row.programId}
						cell={programCell}
						label="By program"
						manual
					/>
				</div>
			{/if}
		</section>

		<section aria-labelledby="aggregate-by-term-title">
			<h2 id="aggregate-by-term-title" class="text-base font-semibold">By term</h2>
			{#if data.aggregate.value.byTerm.length === 0}
				<div class="mt-3">
					<FeedbackState
						kind="empty"
						title="No term rows"
						description="No placements sit in the selected scope."
					/>
				</div>
			{:else}
				{#snippet termCell(row: TermRow, columnId: string)}
					{@const cell = ojtTermCell(row, columnId)}
					<span class={cell.className}>{cell.text}</span>
				{/snippet}

				<div class="mt-3">
					<FlexibleTable
						rows={data.aggregate.value.byTerm}
						columns={ojtTermColumns}
						rowKey={(row: TermRow) => row.termId}
						cell={termCell}
						label="By term"
						manual
					/>
				</div>
			{/if}
		</section>
	{:else}
		<FeedbackState
			kind="error"
			title="OJT totals did not load"
			description={data.aggregate.message}
			href="/admin/reports"
			actionLabel="Retry"
		/>
	{/if}

	<section aria-labelledby="report-summaries-title">
		<h2 id="report-summaries-title" class="text-base font-semibold">Report summaries</h2>
		{#if data.summaries.ok}
			<div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each view.summaryCards as summary (summary.slug)}
					<div class="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-sm hover:border-primary/40 motion-safe:transition-[border-color,transform] motion-safe:duration-200 motion-safe:hover:-translate-y-0.5">
						<a
							class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
							href={resolve(toAppPath(summary.href))}
						>
							{summary.title}
							<HugeiconsIcon icon={ArrowUpRight01Icon} class="ms-1 inline size-4 align-[-0.125rem]" aria-hidden="true" />
						</a>
						<p class="text-sm text-muted-foreground tabular-nums">{summary.rowCountLabel}</p>
						<p class="text-sm text-muted-foreground tabular-nums">
							Updated {summary.updatedLabel}
						</p>
					</div>
				{/each}
			</div>
		{:else}
			<div class="mt-3">
				<FeedbackState
					kind="error"
					title="Report summaries did not load"
					description={data.summaries.message}
					href="/admin/reports"
					actionLabel="Retry"
				/>
			</div>
		{/if}
	</section>
</div>
