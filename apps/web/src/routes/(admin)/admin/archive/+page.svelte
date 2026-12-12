<script lang="ts">
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const typeOptions = [
		{ label: "All types", value: "all" },
		{ label: "Term", value: "term" },
		{ label: "Section", value: "section" },
		{ label: "Section course", value: "section_course" },
		{ label: "Placement", value: "placement" },
		{ label: "Audit", value: "audit" },
	];

	const hrefFor = (target: number) => {
		const params = new URLSearchParams();

		params.set("type", data.type);

		if (data.from) {
			params.set("from", data.from);
		}

		if (data.to) {
			params.set("to", data.to);
		}

		params.set("page", String(target));

		return `/admin/archive?${params.toString()}`;
	};

	const recordHref = (id: string, recordType: string) => {
		const params = new URLSearchParams();

		params.set("type", data.type);

		if (data.from) {
			params.set("from", data.from);
		}

		if (data.to) {
			params.set("to", data.to);
		}

		params.set("id", id);

		params.set("recordType", recordType);

		return `/admin/archive?${params.toString()}`;
	};
</script>

<svelte:head>
	<title>Archive · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Archive"
		description="Archived terms, sections, placements, and audit records. Open a record to read its stored fields."
	/>

	<form method="GET" class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4">
		<div class="grid gap-4 sm:grid-cols-3">
			<Field name="type">
				<FieldLabel>Type</FieldLabel>
				<Select name="type" items={typeOptions} defaultValue={data.type}>
					<SelectTrigger aria-label="Type">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{#each typeOptions as option (option.value)}
							<SelectItem value={option.value}>{option.label}</SelectItem>
						{/each}
					</SelectContent>
				</Select>
			</Field>
			<Field name="from">
				<FieldLabel>From</FieldLabel>
				<Input name="from" type="date" value={data.from} />
			</Field>
			<Field name="to">
				<FieldLabel>To</FieldLabel>
				<Input name="to" type="date" value={data.to} />
			</Field>
		</div>
		<div>
			<Button type="submit">Filter</Button>
		</div>
	</form>

	{#if data.recordId}
		{#if data.record.ok}
			<section
				class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4"
				aria-label="Archived record"
			>
				<div class="flex flex-wrap items-center gap-2">
					<h2 class="text-base font-semibold">{data.record.value.title}</h2>
					<StatusBadge label={formatStatus(data.record.value.type)} />
				</div>
				<p class="text-sm text-muted-foreground">
					Archived {data.record.value.archivedAt
						? formatDateTime(data.record.value.archivedAt)
						: "at an unknown time"}
				</p>
				<dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
					{#each data.record.value.fields as field (field.label)}
						<div>
							<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
								{field.label}
							</dt>
							<dd class="mt-1 text-sm">{field.value || "Not set"}</dd>
						</div>
					{/each}
				</dl>
				{#if data.record.value.children.length > 0}
					<div class="flex flex-wrap gap-2">
						{#each data.record.value.children as child (child.label)}
							<span
								class="inline-flex items-center rounded-full border border-state-neutral-ink/30 bg-state-neutral-soft px-2 py-1 text-xs font-medium text-state-neutral-ink"
							>
								{child.label}: {child.value}
							</span>
						{/each}
					</div>
				{/if}
			</section>
		{:else if data.record.message}
			<FeedbackState
				kind="error"
				title="Archived record did not load"
				description={data.record.message}
			/>
		{/if}
	{/if}

	{#if data.records.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.page.total, "archived record")}</p>

		{#if data.page.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No archived records match"
				description="Try a different type or date range."
			/>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Title</TableHead>
							<TableHead>Type</TableHead>
							<TableHead>Detail</TableHead>
							<TableHead>Archived</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.page.rows as row (row.type + row.id)}
							<TableRow>
								<TableCell class="font-medium">
									<a
										class="underline decoration-transparent underline-offset-4 hover:decoration-current"
										href={recordHref(row.id, row.type)}
									>
										{row.title}
									</a>
								</TableCell>
								<TableCell><StatusBadge label={formatStatus(row.type)} /></TableCell>
								<TableCell>{row.subtitle}</TableCell>
								<TableCell>{formatDateTime(row.archivedAt)}</TableCell>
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
			title="Archive did not load"
			description={data.records.message}
			href="/admin/archive"
			actionLabel="Retry"
		/>
	{/if}
</div>
