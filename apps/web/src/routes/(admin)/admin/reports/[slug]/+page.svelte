<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatCount, formatDate, formatDateTime } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let selectedTerm = $state(data.term);
	let selectedProgram = $state(data.program);
	let selectedStatus = $state(data.status);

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
			<Button href="/admin/reports" variant="outline">All reports</Button>
			<Button href={exportHref} variant="outline">Export CSV</Button>
		</PageHeader>

		<form method="GET" class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4">
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#if filters.includes("term")}
					<Field>
						<FieldLabel for="term">Term</FieldLabel>
						<Select.Root type="single" name="term" bind:value={selectedTerm}>
							<Select.Trigger id="term" aria-label="Term">
								<Select.Value />
							</Select.Trigger>
							<Select.Content>
								{#each termOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					</Field>
				{/if}
				{#if filters.includes("program")}
					<Field>
						<FieldLabel for="program">Program</FieldLabel>
						<Select.Root type="single" name="program" bind:value={selectedProgram}>
							<Select.Trigger id="program" aria-label="Program">
								<Select.Value />
							</Select.Trigger>
							<Select.Content>
								{#each programOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					</Field>
				{/if}
				{#if filters.includes("status")}
					<Field>
						<FieldLabel for="status">Status</FieldLabel>
						<Select.Root type="single" name="status" bind:value={selectedStatus}>
							<Select.Trigger id="status" aria-label="Status">
								<Select.Value />
							</Select.Trigger>
							<Select.Content>
								{#each statusOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					</Field>
				{/if}
				{#if filters.includes("adviser")}
					<Field>
						<FieldLabel for="adviser">Adviser ID</FieldLabel>
						<Input id="adviser" name="adviser" type="text" />
					</Field>
				{/if}
				{#if filters.includes("company")}
					<Field>
						<FieldLabel for="company">Company ID</FieldLabel>
						<Input id="company" name="company" type="text" />
					</Field>
				{/if}
				{#if filters.includes("sectionCourse")}
					<Field>
						<FieldLabel for="sectionCourse">Section course ID</FieldLabel>
						<Input id="sectionCourse" name="sectionCourse" type="text" />
					</Field>
				{/if}
				{#if filters.includes("company_manager")}
					<Field>
						<FieldLabel for="company_manager">Company manager ID</FieldLabel>
						<Input id="company_manager" name="company_manager" type="text" />
					</Field>
				{/if}
				{#if filters.includes("from")}
					<Field>
						<FieldLabel for="from">From</FieldLabel>
						<Input id="from" name="from" type="date" value={data.from} />
					</Field>
				{/if}
				{#if filters.includes("to")}
					<Field>
						<FieldLabel for="to">To</FieldLabel>
						<Input id="to" name="to" type="date" value={data.to} />
					</Field>
				{/if}
			</div>
			<div>
				<Button type="submit" variant="outline">Filter</Button>
			</div>
		</form>

		<p class="text-sm text-muted-foreground">
			{formatCount(data.rowCount, "row")} · Updated {data.updatedAt
				? formatDateTime(data.updatedAt)
				: "not recorded"}
		</p>

		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No rows in this report"
				description="Try a different filter."
			/>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							{#each data.definition.columns as column (column.key)}
								<TableHead>{column.label}</TableHead>
							{/each}
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.page.rows as row, index (index)}
							<TableRow>
								{#each data.definition.columns as column (column.key)}
									<TableCell>{cellText(row[column.key], column.format)}</TableCell>
								{/each}
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}

		{#if data.page.pageCount > 1}
			<div class="flex flex-wrap items-center gap-3">
				{#if data.page.page > 1}
					<Button href={hrefFor(data.page.page - 1)} variant="outline">Previous</Button>
				{/if}
				<span class="text-sm text-muted-foreground">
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
