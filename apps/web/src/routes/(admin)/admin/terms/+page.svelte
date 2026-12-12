<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import Pager from "#lib/admin/components/pager.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, formatDate, formatStatus, matchCount } from "#lib/admin/format.ts";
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

	const stateOptions = [
		{ label: "All states", value: "" },
		{ label: "Planned", value: "planned" },
		{ label: "Active", value: "active" },
		{ label: "Closed", value: "closed" },
	];
</script>

<svelte:head>
	<title>Terms · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="Terms" description="School terms. Open a term to edit its dates, state, and holidays.">
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/terms/new">New term</a>
			{/snippet}
		</Button>
	</PageHeader>

	<FilterBar search={data.search} searchLabel="Search terms" status={data.archive} statuses={archiveOptions}>
		<Select name="state" items={stateOptions} defaultValue={data.state}>
			<SelectTrigger aria-label="Term state">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{#each stateOptions as option (option.value)}
					<SelectItem value={option.value}>{option.label}</SelectItem>
				{/each}
			</SelectContent>
		</Select>
	</FilterBar>

	{#if data.terms.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.page.total, "term")}</p>

		{#if data.page.rows.length === 0}
			<FeedbackState kind="empty" title="No terms match" description="Try a different search, or create a new term." />
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Name</TableHead>
							<TableHead>Code</TableHead>
							<TableHead>State</TableHead>
							<TableHead>Starts</TableHead>
							<TableHead>Ends</TableHead>
							<TableHead>Sections</TableHead>
							<TableHead>Courses</TableHead>
							<TableHead>Students</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.page.rows as term (term.id)}
							<TableRow>
								<TableCell class="font-medium">
									<a class="underline decoration-transparent underline-offset-4 hover:decoration-current" href={`/admin/terms/${term.id}`}>
										{term.name}
									</a>
								</TableCell>
								<TableCell>{term.code}</TableCell>
								<TableCell>
									{#if term.archived}
										<StatusBadge label="Archived" tone="neutral" />
									{:else}
										<StatusBadge label={formatStatus(term.state)} />
									{/if}
								</TableCell>
								<TableCell>{formatDate(term.startsAt)}</TableCell>
								<TableCell>{formatDate(term.endsAt)}</TableCell>
								<TableCell>{formatCount(term.sectionCount, "section")}</TableCell>
								<TableCell>{formatCount(term.courseCount, "course")}</TableCell>
								<TableCell>{formatCount(term.studentCount, "student")}</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}

		<Pager basePath="/admin/terms" search={data.search} status={data.archive} page={data.page.page} pageCount={data.page.pageCount} />
	{:else}
		<FeedbackState kind="error" title="Terms did not load" description={data.terms.message} href="/admin/terms" actionLabel="Retry" />
	{/if}
</div>
