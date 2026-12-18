<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterInput from "#lib/admin/components/filter-input.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatCount, formatDate, formatDateTime } from "#lib/admin/format.ts";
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

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type ReportRowBase = PageData["page"]["rows"][number];

	type IndexedReportRow = ReportRowBase & { readonly __index: number };

	const reportRows = $derived(
		data.page.rows.map((row, index) => ({ ...row, __index: index })),
	);

	const reportColumns = $derived(
		(data.definition?.columns ?? []).map((column) => {
			const base = {
				id: column.key,
				label: column.label,
				value: (row: IndexedReportRow) => row[column.key] ?? "Not set",
			};

			if (column.format === "integer") {
				return { ...base, align: "right" as const };
			}

			return base;
		}),
	);

	let selectedTerm = $derived(data.term);
	let selectedProgram = $derived(data.program);
	let selectedStatus = $derived(data.status);

	const statusOptions = [
		{ label: "All statuses", value: "" },
		{ label: "Active", value: "active" },
		{ label: "Completed", value: "completed" },
		{ label: "Ended", value: "ended" },
	];

	const termOptions = $derived([{ label: "All terms", value: "" }, ...data.terms]);

	const programOptions = $derived([
		{ label: "All programs", value: "" },
		...data.programs,
	]);

	const filters = $derived(data.definition?.filters ?? []);

	const slug = $derived(data.definition?.slug ?? "");

	const exportHref = $derived(
		data.exportQuery
			? `/admin/reports/${slug}/export?${data.exportQuery}`
			: `/admin/reports/${slug}/export`,
	);

	const cellText = (
		value: string | number | null | undefined,
		format: string | undefined,
	) => {
		if (value === null || value === undefined || value === "") {
			return "Not set";
		}

		if (format === "date") {
			return formatDate(String(value));
		}

		if (format === "datetime") {
			return formatDateTime(String(value));
		}

		return String(value);
	};

	const hrefFor = (target: number) => {
		const params = new URLSearchParams(data.exportQuery);

		params.set("size", String(data.page.size));
		params.set("page", String(target));

		return `/admin/reports/${slug}?${params.toString()}`;
	};
</script>

<svelte:head>
	<title>{data.definition?.title ?? "Report"} · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.ok && data.definition}
		<PageHeader title={data.definition.title} description={data.definition.description}>
			<Button href="/admin/reports" variant="outline">
				<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4 rtl:-scale-x-100" aria-hidden="true" />
				All reports
			</Button>
			<Button href={exportHref} variant="outline" download="">
				<HugeiconsIcon icon={Download01Icon} class="size-4" aria-hidden="true" />
				Export CSV
			</Button>
		</PageHeader>

		<FilterBar
			hasActiveFilters={Boolean(data.term) ||
				Boolean(data.program) ||
				Boolean(data.status) ||
				Boolean(data.adviser) ||
				Boolean(data.company) ||
				Boolean(data.sectionCourse) ||
				Boolean(data.company_manager) ||
				Boolean(data.from) ||
				Boolean(data.to)}
		>
			{#if filters.includes("term")}
				<FilterSelect
					name="term"
					label="Term"
					icon={Calendar01Icon}
					options={termOptions}
					bind:value={selectedTerm}
					triggerId="term"
				/>
			{/if}
			{#if filters.includes("program")}
				<FilterSelect
					name="program"
					label="Program"
					icon={GraduationCapIcon}
					options={programOptions}
					bind:value={selectedProgram}
					triggerId="program"
				/>
			{/if}
			{#if filters.includes("status")}
				<FilterSelect
					name="status"
					label="Status"
					icon={Tag01Icon}
					options={statusOptions}
					bind:value={selectedStatus}
					triggerId="status"
				/>
			{/if}
			{#if filters.includes("adviser")}
				<FilterInput name="adviser" label="Adviser ID" icon={UserIcon} value={data.adviser} />
			{/if}
			{#if filters.includes("company")}
				<FilterInput name="company" label="Company ID" icon={Building02Icon} value={data.company} />
			{/if}
			{#if filters.includes("sectionCourse")}
				<FilterInput
					name="sectionCourse"
					label="Section course ID"
					icon={Book01Icon}
					value={data.sectionCourse}
				/>
			{/if}
			{#if filters.includes("company_manager")}
				<FilterInput
					name="company_manager"
					label="Company manager ID"
					icon={UserCogIcon}
					value={data.company_manager}
				/>
			{/if}
			{#if filters.includes("from")}
				<FilterInput name="from" label="From" icon={Calendar01Icon} type="date" value={data.from} />
			{/if}
			{#if filters.includes("to")}
				<FilterInput name="to" label="To" icon={Calendar01Icon} type="date" value={data.to} />
			{/if}
		</FilterBar>

		<div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
			<span class="inline-flex items-center gap-2 tabular-nums">
				<HugeiconsIcon icon={FileTextIcon} class="size-4 text-primary" aria-hidden="true" />
				{formatCount(data.rowCount, "row")}
			</span>
			<span class="inline-flex items-center gap-2 tabular-nums">
				<HugeiconsIcon icon={Clock01Icon} class="size-4 text-primary" aria-hidden="true" />
				Updated {data.updatedAt ? formatDateTime(data.updatedAt) : "not recorded"}
			</span>
		</div>

		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No rows in this report"
				description="Try a different filter."
			/>
		{:else}
			{#snippet reportCell(row: IndexedReportRow, columnId: string)}
				{@const column = data.definition?.columns.find((entry) => entry.key === columnId)}
				<span class="tabular-nums">{cellText(row[columnId], column?.format)}</span>
			{/snippet}

			<FlexibleTable
				rows={reportRows}
				columns={reportColumns}
				rowKey={(row: IndexedReportRow) => String(row.__index)}
				cell={reportCell}
				label={data.definition.title}
				manual
			/>
		{/if}

		{#if data.page.pageCount > 1}
			<div class="flex flex-wrap items-center gap-3">
				{#if data.page.page > 1}
					<Button href={hrefFor(data.page.page - 1)} variant="outline">Previous</Button>
				{/if}
				<span class="text-sm text-muted-foreground tabular-nums">
					Page {data.page.page} of {data.page.pageCount}
				</span>
				{#if data.page.page < data.page.pageCount}
					<Button href={hrefFor(data.page.page + 1)} variant="outline">Next</Button>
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
