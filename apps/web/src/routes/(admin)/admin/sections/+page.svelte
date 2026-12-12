<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, matchCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data }: Props = $props();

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
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/sections/new">New section</a>
			{/snippet}
		</Button>
	</PageHeader>

	<FilterBar search={data.search} searchLabel="Search sections" status={data.archive} statuses={archiveOptions}>
		<Select name="term" items={termFilterOptions} defaultValue={data.termCode}>
			<SelectTrigger aria-label="Term">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{#each termFilterOptions as option (option.value)}
					<SelectItem value={option.value}>{option.label}</SelectItem>
				{/each}
			</SelectContent>
		</Select>
		<Select name="program" items={programFilterOptions} defaultValue={data.programCode}>
			<SelectTrigger aria-label="Program">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{#each programFilterOptions as option (option.value)}
					<SelectItem value={option.value}>{option.label}</SelectItem>
				{/each}
			</SelectContent>
		</Select>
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
