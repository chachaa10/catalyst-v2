<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatCount, formatDateTime } from "#lib/admin/format.ts";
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

	const summaryCards = [
		{ key: "placements", label: "Placements" },
		{ key: "active", label: "Active" },
		{ key: "completed", label: "Completed" },
		{ key: "ended", label: "Ended" },
	] as const;
</script>

<svelte:head>
	<title>Reports · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Reports"
		description="OJT totals by term and program, with the standard report summaries below."
	>
		<Button variant="outline" href={exportHref}>Export OJT totals CSV</Button>
	</PageHeader>

	<form method="GET" class="flex flex-wrap items-end gap-3">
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
		<Button type="submit" variant="outline">Filter</Button>
	</form>

	{#if data.aggregate.ok}
		<section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="OJT totals">
			{#each summaryCards as card (card.key)}
				<div class="rounded-xl border border-border bg-card px-4 py-4">
					<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{card.label}</p>
					<p class="mt-2 text-2xl font-semibold">{data.aggregate.value.totals[card.key]}</p>
				</div>
			{/each}
			<div class="rounded-xl border border-border bg-card px-4 py-4 sm:col-span-2 lg:col-span-4">
				<p class="text-sm text-muted-foreground">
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
				<div class="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Program</TableHead>
								<TableHead>Placements</TableHead>
								<TableHead>Active</TableHead>
								<TableHead>Completed</TableHead>
								<TableHead>Ended</TableHead>
								<TableHead>Recorded minutes</TableHead>
								<TableHead>Target minutes</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each data.aggregate.value.byProgram as row (row.programId)}
								<TableRow>
									<TableCell class="font-medium">{row.programCode}</TableCell>
									<TableCell>{row.placements}</TableCell>
									<TableCell>{row.active}</TableCell>
									<TableCell>{row.completed}</TableCell>
									<TableCell>{row.ended}</TableCell>
									<TableCell>{row.recordedMinutes}</TableCell>
									<TableCell>{row.targetMinutes ?? "Not set"}</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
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
				<div class="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Term</TableHead>
								<TableHead>Placements</TableHead>
								<TableHead>Active</TableHead>
								<TableHead>Completed</TableHead>
								<TableHead>Ended</TableHead>
								<TableHead>Recorded minutes</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each data.aggregate.value.byTerm as row (row.termId)}
								<TableRow>
									<TableCell class="font-medium">{row.termCode}</TableCell>
									<TableCell>{row.placements}</TableCell>
									<TableCell>{row.active}</TableCell>
									<TableCell>{row.completed}</TableCell>
									<TableCell>{row.ended}</TableCell>
									<TableCell>{row.recordedMinutes}</TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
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
					<div class="flex flex-col gap-2 rounded-xl border border-border bg-card px-4 py-4">
						<a
							class="font-medium underline decoration-transparent underline-offset-4 hover:decoration-current"
							href={summaryHref(summary.slug)}
						>
							{summary.title}
						</a>
						<p class="text-sm text-muted-foreground">{formatCount(summary.rowCount, "row")}</p>
						<p class="text-sm text-muted-foreground">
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
