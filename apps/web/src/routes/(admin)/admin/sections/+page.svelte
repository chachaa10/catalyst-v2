<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, matchCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data }: Props = $props();

	let selectedTerm = $state(data.termCode);
	let selectedProgram = $state(data.programCode);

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

<div class="flex flex-col gap-6">
	<PageHeader title="Sections" description="Class sections by program and term. Open a section to see its courses and students.">
		<Button variant="outline" href="/admin/sections/new">New section</Button>
	</PageHeader>

	<FilterBar search={data.search} searchLabel="Search sections" status={data.archive} statuses={archiveOptions}>
		<Select.Root type="single" name="term" bind:value={selectedTerm}>
			<Select.Trigger aria-label="Term">
				<Select.Value />
			</Select.Trigger>
			<Select.Content>
				{#each termFilterOptions as option (option.value)}
					<Select.Item value={option.value}>{option.label}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
		<Select.Root type="single" name="program" bind:value={selectedProgram}>
			<Select.Trigger aria-label="Program">
				<Select.Value />
			</Select.Trigger>
			<Select.Content>
				{#each programFilterOptions as option (option.value)}
					<Select.Item value={option.value}>{option.label}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
	</FilterBar>

	{#if data.sections.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.page.total, "section")}</p>

		{#if data.page.rows.length === 0}
			<FeedbackState kind="empty" title="No sections match" description="Try a different search, or create a new section." />
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Section</TableHead>
							<TableHead>Program</TableHead>
							<TableHead>Term</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Courses</TableHead>
							<TableHead>Students</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.page.rows as section (section.id)}
							<TableRow>
								<TableCell class="font-medium">
									<a class="underline decoration-transparent underline-offset-4 hover:decoration-current" href={`/admin/sections/${section.id}`}>
										{section.code}
									</a>
								</TableCell>
								<TableCell>{section.programName} · {section.programCode}</TableCell>
								<TableCell>{section.termCode}</TableCell>
								<TableCell>
									<StatusBadge label={section.archived ? "Archived" : "Active"} tone={section.archived ? "neutral" : "success"} />
								</TableCell>
								<TableCell>{formatCount(section.courseCount, "course")}</TableCell>
								<TableCell>{formatCount(section.studentCount, "student")}</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}

		<Pager basePath="/admin/sections" search={data.search} status={data.archive} page={data.page.page} pageCount={data.page.pageCount} />
	{:else}
		<FeedbackState kind="error" title="Sections did not load" description={data.sections.message} href="/admin/sections" actionLabel="Retry" />
	{/if}
</div>
