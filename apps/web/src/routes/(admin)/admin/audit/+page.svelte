<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let selectedOutcome = $state(data.outcome);
	let selectedTargetType = $state(data.targetType);

	const outcomeOptions = [
		{ label: "All outcomes", value: "" },
		{ label: "Done", value: "done" },
		{ label: "Denied", value: "denied" },
		{ label: "Failed", value: "failed" },
	];

	const targetTypeOptions = $derived([
		{ label: "All types", value: "" },
		...data.targetTypes.map((value) => ({ label: formatStatus(value), value })),
	]);

	const hrefFor = (target: number) => {
		const params = new URLSearchParams();

		if (data.action) {
			params.set("action", data.action);
		}

		if (data.actorId) {
			params.set("actorId", data.actorId);
		}

		if (data.from) {
			params.set("from", data.from);
		}

		if (data.outcome) {
			params.set("outcome", data.outcome);
		}

		if (data.targetId) {
			params.set("targetId", data.targetId);
		}

		if (data.targetType) {
			params.set("targetType", data.targetType);
		}

		if (data.to) {
			params.set("to", data.to);
		}

		params.set("page", String(target));

		params.set("size", String(data.limit));

		return `/admin/audit?${params.toString()}`;
	};
</script>

<svelte:head>
	<title>Audit trail · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Audit trail"
		description="Recorded actions across the console. Filter by action, actor, target, outcome, or date range."
	>
		<Button variant="outline" href="/admin/archive">Archived records</Button>
	</PageHeader>

	<form method="GET" class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4">
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			<Field>
				<FieldLabel for="action">Action</FieldLabel>
				<Input id="action" name="action" type="text" value={data.action} placeholder="placement.end" />
			</Field>
			<Field>
				<FieldLabel for="outcome">Outcome</FieldLabel>
				<Select.Root type="single" name="outcome" bind:value={selectedOutcome}>
					<Select.Trigger id="outcome" aria-label="Outcome">
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						{#each outcomeOptions as option (option.value)}
							<Select.Item value={option.value}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</Field>
			<Field>
				<FieldLabel for="targetType">Target type</FieldLabel>
				<Select.Root type="single" name="targetType" bind:value={selectedTargetType}>
					<Select.Trigger id="targetType" aria-label="Target type">
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						{#each targetTypeOptions as option (option.value)}
							<Select.Item value={option.value}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</Field>
			<Field>
				<FieldLabel for="targetId">Target ID</FieldLabel>
				<Input id="targetId" name="targetId" type="text" value={data.targetId} />
			</Field>
			<Field>
				<FieldLabel for="actorId">Actor ID</FieldLabel>
				<Input id="actorId" name="actorId" type="text" value={data.actorId} />
			</Field>
			<Field>
				<FieldLabel for="from">From</FieldLabel>
				<Input id="from" name="from" type="date" value={data.from} />
			</Field>
			<Field>
				<FieldLabel for="to">To</FieldLabel>
				<Input id="to" name="to" type="date" value={data.to} />
			</Field>
		</div>
		<div>
			<Button type="submit" variant="outline">Filter</Button>
		</div>
	</form>

	{#if data.audit.ok}
		<p class="text-sm text-muted-foreground">{matchCount(data.total, "audit record")}</p>

		{#if data.audit.value.length === 0}
			<FeedbackState
				kind="empty"
				title="No audit records match"
				description="Try a different filter."
			/>
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>When</TableHead>
							<TableHead>Action</TableHead>
							<TableHead>Outcome</TableHead>
							<TableHead>Actor</TableHead>
							<TableHead>Target</TableHead>
							<TableHead>Reason</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.audit.value as row (row.id)}
							<TableRow>
								<TableCell>{formatDateTime(row.createdAt)}</TableCell>
								<TableCell class="font-medium">{row.action}</TableCell>
								<TableCell><StatusBadge label={formatStatus(row.outcome)} /></TableCell>
								<TableCell>
									{row.actorName ?? row.actorId ?? "System"}
									{#if row.actorRole}
										<span class="block text-xs text-muted-foreground">{formatStatus(row.actorRole)}</span>
									{/if}
								</TableCell>
								<TableCell>
									{formatStatus(row.targetType)}
									{#if row.targetId}
										<span class="block text-xs text-muted-foreground">{row.targetId}</span>
									{/if}
								</TableCell>
								<TableCell>{row.reason ?? "No reason recorded"}</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}

		{#if data.pageCount > 1}
			<div class="flex flex-wrap items-center gap-3">
				{#if data.page > 1}
					<Button variant="outline" href={hrefFor(data.page - 1)}>Previous</Button>
				{/if}
				<span class="text-sm text-muted-foreground">Page {data.page} of {data.pageCount}</span>
				{#if data.page < data.pageCount}
					<Button variant="outline" href={hrefFor(data.page + 1)}>Next</Button>
				{/if}
			</div>
		{/if}
	{:else}
		<FeedbackState
			kind="error"
			title="Audit trail did not load"
			description={data.audit.message}
			href="/admin/audit"
			actionLabel="Retry"
		/>
	{/if}
</div>
