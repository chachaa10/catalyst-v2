<script lang="ts">
	import { resolve } from "$app/paths";
	import { Button } from "#lib/components/ui/button/index.js";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatCount, matchCount } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data }: Props = $props();

	let selectedTerm = $derived(data.termCode);
	let selectedProgram = $derived(data.programCode);

	type SectionRow = (typeof data.page.rows)[number];

	const columns = [
		{ id: "section", label: "Section", value: (section: SectionRow) => section.code },
		{ id: "program", label: "Program", value: (section: SectionRow) => `${section.programName} · ${section.programCode}` },
		{ id: "term", label: "Term", value: (section: SectionRow) => section.termCode },
		{ id: "status", label: "Status", value: (section: SectionRow) => (section.archived ? "Archived" : "Active") },
		{ id: "courses", label: "Courses", align: "right", value: (section: SectionRow) => section.courseCount },
		{ id: "students", label: "Students", align: "right", value: (section: SectionRow) => section.studentCount },
	] as const;

	const archiveOptions = [
		{ label: "Not archived", value: "" },
		{ label: "Archived", value: "archived" },
		{ label: "All", value: "all" },
	];

	const termFilterOptions = $derived([{ label: "All terms", value: "" }, ...data.termOptions]);
	const programFilterOptions = $derived([{ label: "All programs", value: "" }, ...data.programOptions]);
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
		statuses={archiveOptions}
		hasActiveFilters={Boolean(data.termCode) || Boolean(data.programCode)}
	>
		<FilterSelect
			name="term"
			label="Term"
			icon={Calendar01Icon}
			options={termFilterOptions}
			bind:value={selectedTerm}
		/>
		<FilterSelect
			name="program"
			label="Program"
			icon={GraduationCapIcon}
			options={programFilterOptions}
			bind:value={selectedProgram}
		/>
	</FilterBar>

	{#if data.sections.ok}
		{#if data.page.rows.length === 0}
			<FeedbackState kind="empty" title="No sections match" description="Try a different search, or create a new section." />
		{:else}
			<FlexibleTable
				rows={data.page.rows}
				{columns}
				rowKey={(section: SectionRow) => section.id}
				{cell}
				label="Sections"
				resultLabel={matchCount(data.page.total, "section")}
				manual
				statusColumn="status"
			/>

			{#snippet cell(section: SectionRow, columnId: string)}
				{#if columnId === "section"}
					<a
						class="font-semibold text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:transition-colors"
						href={resolve("/(admin)/admin/sections/[id]", { id: section.id })}
					>
						{section.code}
					</a>
				{:else if columnId === "program"}
					{section.programName} · {section.programCode}
				{:else if columnId === "term"}
					{section.termCode}
				{:else if columnId === "status"}
					<StatusBadge label={section.archived ? "Archived" : "Active"} tone={section.archived ? "neutral" : "success"} />
				{:else if columnId === "courses"}
					<span class="tabular-nums">{formatCount(section.courseCount, "course")}</span>
				{:else if columnId === "students"}
					<span class="tabular-nums">{formatCount(section.studentCount, "student")}</span>
				{/if}
			{/snippet}
		{/if}

		<Pager basePath="/admin/sections" search={data.search} status={data.archive} params={{ term: data.termCode, program: data.programCode }} page={data.page.page} pageCount={data.page.pageCount} size={data.page.size} />
	{:else}
		<FeedbackState kind="error" title="Sections did not load" description={data.sections.message} href="/admin/sections" actionLabel="Retry" />
	{/if}
</div>
