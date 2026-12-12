<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatCount, formatDate, formatDateTime } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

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
			<Button>
				{#snippet render({ props })}
					<a {...props} href="/admin/reports">All reports</a>
				{/snippet}
			</Button>
			<Button>
				{#snippet render({ props })}
					<a {...props} href={exportHref}>Export CSV</a>
				{/snippet}
			</Button>
		</PageHeader>

		<form method="GET" class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4">
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#if filters.includes("term")}
					<Field name="term">
						<FieldLabel>Term</FieldLabel>
						<Select name="term" items={termOptions} defaultValue={data.term}>
							<SelectTrigger aria-label="Term">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{#each termOptions as option (option.value)}
									<SelectItem value={option.value}>{option.label}</SelectItem>
								{/each}
							</SelectContent>
						</Select>
					</Field>
				{/if}
				{#if filters.includes("program")}
					<Field name="program">
						<FieldLabel>Program</FieldLabel>
						<Select name="program" items={programOptions} defaultValue={data.program}>
							<SelectTrigger aria-label="Program">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{#each programOptions as option (option.value)}
									<SelectItem value={option.value}>{option.label}</SelectItem>
								{/each}
							</SelectContent>
						</Select>
					</Field>
				{/if}
				{#if filters.includes("status")}
					<Field name="status">
						<FieldLabel>Status</FieldLabel>
						<Select name="status" items={statusOptions} defaultValue={data.status}>
							<SelectTrigger aria-label="Status">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{#each statusOptions as option (option.value)}
									<SelectItem value={option.value}>{option.label}</SelectItem>
								{/each}
							</SelectContent>
						</Select>
					</Field>
				{/if}
				{#if filters.includes("adviser")}
					<Field name="adviser">
						<FieldLabel>Adviser ID</FieldLabel>
						<Input name="adviser" type="text" />
					</Field>
				{/if}
				{#if filters.includes("company")}
					<Field name="company">
						<FieldLabel>Company ID</FieldLabel>
						<Input name="company" type="text" />
					</Field>
				{/if}
				{#if filters.includes("sectionCourse")}
					<Field name="sectionCourse">
						<FieldLabel>Section course ID</FieldLabel>
						<Input name="sectionCourse" type="text" />
					</Field>
				{/if}
				{#if filters.includes("company_manager")}
					<Field name="company_manager">
						<FieldLabel>Company manager ID</FieldLabel>
						<Input name="company_manager" type="text" />
					</Field>
				{/if}
				{#if filters.includes("from")}
					<Field name="from">
						<FieldLabel>From</FieldLabel>
						<Input name="from" type="date" value={data.from} />
					</Field>
				{/if}
				{#if filters.includes("to")}
					<Field name="to">
						<FieldLabel>To</FieldLabel>
						<Input name="to" type="date" value={data.to} />
					</Field>
				{/if}
			</div>
			<div>
				<Button type="submit">Filter</Button>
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
					<Button>
						{#snippet render({ props })}
							<a {...props} href={hrefFor(data.page.page - 1)}>Previous</a>
						{/snippet}
					</Button>
				{/if}
				<span class="text-sm text-muted-foreground">
					Page {data.page.page} of {data.page.pageCount}
				</span>
				{#if data.page.page < data.page.pageCount}
					<Button>
						{#snippet render({ props })}
							<a {...props} href={hrefFor(data.page.page + 1)}>Next</a>
						{/snippet}
					</Button>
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
