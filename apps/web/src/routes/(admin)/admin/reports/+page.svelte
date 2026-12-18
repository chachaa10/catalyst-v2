<script lang="ts">
	import { resolve } from "$app/paths";
	import { toAppPath } from "#lib/navigation/app-path.js";
	import { Button } from "#lib/components/ui/button/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatCount, formatDateTime } from "#lib/admin/format.ts";
	import Activity01Icon from "@hugeicons/core-free-icons/Activity01Icon";
	import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import CircleCheckIcon from "@hugeicons/core-free-icons/CircleCheckIcon";
	import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import Flag01Icon from "@hugeicons/core-free-icons/Flag01Icon";
	import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
	import Tag01Icon from "@hugeicons/core-free-icons/Tag01Icon";
	import { HugeiconsIcon } from '@hugeicons/svelte';
import type { IconSvgElement } from '@hugeicons/svelte';
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { untrack } from "svelte";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type ProgramRow = Extract<PageData["aggregate"], { ok: true }>["value"]["byProgram"][number];

	type TermRow = Extract<PageData["aggregate"], { ok: true }>["value"]["byTerm"][number];

	const programColumns = [
		{ id: "program", label: "Program", value: (row: ProgramRow) => row.programCode },
		{ id: "placements", label: "Placements", align: "right" as const, value: (row: ProgramRow) => row.placements },
		{ id: "active", label: "Active", align: "right" as const, value: (row: ProgramRow) => row.active },
		{ id: "completed", label: "Completed", align: "right" as const, value: (row: ProgramRow) => row.completed },
		{ id: "ended", label: "Ended", align: "right" as const, value: (row: ProgramRow) => row.ended },
		{
			id: "recordedMinutes",
			label: "Recorded minutes",
			align: "right" as const,
			value: (row: ProgramRow) => row.recordedMinutes,
		},
		{
			id: "targetMinutes",
			label: "Target minutes",
			align: "right" as const,
			value: (row: ProgramRow) => row.targetMinutes ?? "Not set",
		},
	] as const;

	const termColumns = [
		{ id: "term", label: "Term", value: (row: TermRow) => row.termCode },
		{ id: "placements", label: "Placements", align: "right" as const, value: (row: TermRow) => row.placements },
		{ id: "active", label: "Active", align: "right" as const, value: (row: TermRow) => row.active },
		{ id: "completed", label: "Completed", align: "right" as const, value: (row: TermRow) => row.completed },
		{ id: "ended", label: "Ended", align: "right" as const, value: (row: TermRow) => row.ended },
		{
			id: "recordedMinutes",
			label: "Recorded minutes",
			align: "right" as const,
			value: (row: TermRow) => row.recordedMinutes,
		},
	] as const;

	let selectedTerm = $state(untrack(() => data.term));
	let selectedProgram = $state(untrack(() => data.program));
	let selectedStatus = $state(untrack(() => data.status));

	$effect(() => {
		const { term } = data;
		untrack(() => {
			if (selectedTerm !== term) {
				selectedTerm = term;
			}
		});
	});

	$effect(() => {
		const { program } = data;
		untrack(() => {
			if (selectedProgram !== program) {
				selectedProgram = program;
			}
		});
	});

	$effect(() => {
		const { status } = data;
		untrack(() => {
			if (selectedStatus !== status) {
				selectedStatus = status;
			}
		});
	});

	const statusOptions = [
		{ label: "All statuses", value: "" },
		{ label: "Active", value: "active" },
		{ label: "Completed", value: "completed" },
		{ label: "Ended", value: "ended" },
	];

	const termOptions = $derived([
		{ label: "All terms", value: "" },
		...data.terms,
	]);

	const programOptions = $derived([
		{ label: "All programs", value: "" },
		...data.programs,
	]);

	const exportHref = $derived.by(() => {
		const params = new URLSearchParams();

		if (data.term) {
			params.set("term", data.term);
		}

		if (data.program) {
			params.set("program", data.program);
		}

		if (data.status) {
			params.set("status", data.status);
		}

		const query = params.toString();

		return query ? `/admin/reports/export?${query}` : "/admin/reports/export";
	});

	const summaryHref = (slug: string) => {
		const params = new URLSearchParams();

		if (data.term) {
			params.set("term", data.term);
		}

		if (data.program) {
			params.set("program", data.program);
		}

		if (data.status) {
			params.set("status", data.status);
		}

		const query = params.toString();

		return query ? `/admin/reports/${slug}?${query}` : `/admin/reports/${slug}`;
	};

	interface SummaryCard {
		key: "placements" | "active" | "completed" | "ended";
		label: string;
		icon: IconSvgElement;
		chip: string;
	}

	const summaryCards: readonly SummaryCard[] = [
		{
			key: "placements",
			label: "Placements",
			icon: Briefcase01Icon,
			chip: "border-primary/25 bg-primary/10 text-primary",
		},
		{
			key: "active",
			label: "Active",
			icon: Activity01Icon,
			chip: "border-state-info-ink/30 bg-state-info-soft text-state-info-ink",
		},
		{
			key: "completed",
			label: "Completed",
			icon: CircleCheckIcon,
			chip: "border-state-success-ink/30 bg-state-success-soft text-state-success-ink",
		},
		{
			key: "ended",
			label: "Ended",
			icon: Flag01Icon,
			chip: "border-state-neutral-ink/30 bg-state-neutral-soft text-state-neutral-ink",
		},
	];
</script>

<svelte:head>
	<title>Reports · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Reports"
		description="OJT totals by term and program, with the standard report summaries below."
	>
		<Button variant="outline" href={exportHref} download="">
			<HugeiconsIcon icon={Download01Icon} class="size-4" aria-hidden="true" />
			Export OJT totals CSV
		</Button>
	</PageHeader>

	<FilterBar
		hasActiveFilters={Boolean(data.term) || Boolean(data.program) || Boolean(data.status)}
	>
		<FilterSelect
			name="term"
			label="Term"
			icon={Calendar01Icon}
			options={termOptions}
			bind:value={selectedTerm}
			triggerId="term"
		/>
		<FilterSelect
			name="program"
			label="Program"
			icon={GraduationCapIcon}
			options={programOptions}
			bind:value={selectedProgram}
			triggerId="program"
		/>
		<FilterSelect
			name="status"
			label="Status"
			icon={Tag01Icon}
			options={statusOptions}
			bind:value={selectedStatus}
			triggerId="status"
		/>
	</FilterBar>

	{#if data.aggregate.ok}
		<section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="OJT totals">
			{#each summaryCards as card (card.key)}
				<div class="rounded-xl border border-border bg-card p-5 shadow-sm">
					<div class="flex items-start justify-between gap-3">
						<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{card.label}</p>
						<span class="grid size-9 shrink-0 place-items-center rounded-lg border {card.chip}" aria-hidden="true">
							<HugeiconsIcon icon={card.icon} class="size-4" />
						</span>
					</div>
					<p class="mt-2 text-2xl font-semibold tabular-nums">{data.aggregate.value.totals[card.key]}</p>
				</div>
			{/each}
			<div class="flex items-center gap-2.5 rounded-xl border border-border bg-card px-5 py-4 shadow-sm sm:col-span-2 lg:col-span-4">
				<span class="grid size-8 shrink-0 place-items-center rounded-lg border border-state-info-ink/30 bg-state-info-soft text-state-info-ink" aria-hidden="true">
					<HugeiconsIcon icon={Clock01Icon} class="size-4" />
				</span>
				<p class="text-sm text-muted-foreground tabular-nums">
					{formatCount(data.aggregate.value.totals.recordedMinutes, "minute")} recorded across the selected scope.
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
					{#if columnId === "program"}
						<span class="font-medium">{row.programCode}</span>
					{:else if columnId === "placements"}
						<span class="tabular-nums">{row.placements}</span>
					{:else if columnId === "active"}
						<span class="tabular-nums">{row.active}</span>
					{:else if columnId === "completed"}
						<span class="tabular-nums">{row.completed}</span>
					{:else if columnId === "ended"}
						<span class="tabular-nums">{row.ended}</span>
					{:else if columnId === "recordedMinutes"}
						<span class="tabular-nums">{row.recordedMinutes}</span>
					{:else if columnId === "targetMinutes"}
						<span class="tabular-nums">{row.targetMinutes ?? "Not set"}</span>
					{/if}
				{/snippet}

				<div class="mt-3">
					<FlexibleTable
						rows={data.aggregate.value.byProgram}
						columns={programColumns}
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
					{#if columnId === "term"}
						<span class="font-medium">{row.termCode}</span>
					{:else if columnId === "placements"}
						<span class="tabular-nums">{row.placements}</span>
					{:else if columnId === "active"}
						<span class="tabular-nums">{row.active}</span>
					{:else if columnId === "completed"}
						<span class="tabular-nums">{row.completed}</span>
					{:else if columnId === "ended"}
						<span class="tabular-nums">{row.ended}</span>
					{:else if columnId === "recordedMinutes"}
						<span class="tabular-nums">{row.recordedMinutes}</span>
					{/if}
				{/snippet}

				<div class="mt-3">
					<FlexibleTable
						rows={data.aggregate.value.byTerm}
						columns={termColumns}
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
				{#each data.summaries.value as summary (summary.slug)}
					<div class="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-sm hover:border-primary/40 motion-safe:transition-[border-color,transform] motion-safe:duration-200 motion-safe:hover:-translate-y-0.5">
						<a
							class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
							href={resolve(toAppPath(summaryHref(summary.slug)))}
						>
							{summary.title}
							<HugeiconsIcon icon={ArrowUpRight01Icon} class="ms-1 inline size-4 align-[-0.125rem]" aria-hidden="true" />
						</a>
						<p class="text-sm text-muted-foreground tabular-nums">{formatCount(summary.rowCount, "row")}</p>
						<p class="text-sm text-muted-foreground tabular-nums">
							Updated {summary.updatedAt ? formatDateTime(summary.updatedAt) : "not recorded"}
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
