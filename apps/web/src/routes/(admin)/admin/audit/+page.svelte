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
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/archive">Archived records</a>
			{/snippet}
		</Button>
	</PageHeader>

	<form method="GET" class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4">
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			<Field name="action">
				<FieldLabel>Action</FieldLabel>
				<Input name="action" type="text" value={data.action} placeholder="placement.end" />
			</Field>
			<Field name="outcome">
				<FieldLabel>Outcome</FieldLabel>
				<Select name="outcome" items={outcomeOptions} defaultValue={data.outcome}>
					<SelectTrigger aria-label="Outcome">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{#each outcomeOptions as option (option.value)}
							<SelectItem value={option.value}>{option.label}</SelectItem>
						{/each}
					</SelectContent>
				</Select>
			</Field>
			<Field name="targetType">
				<FieldLabel>Target type</FieldLabel>
				<Select name="targetType" items={targetTypeOptions} defaultValue={data.targetType}>
					<SelectTrigger aria-label="Target type">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{#each targetTypeOptions as option (option.value)}
							<SelectItem value={option.value}>{option.label}</SelectItem>
						{/each}
					</SelectContent>
				</Select>
			</Field>
			<Field name="targetId">
				<FieldLabel>Target ID</FieldLabel>
				<Input name="targetId" type="text" value={data.targetId} />
			</Field>
			<Field name="actorId">
				<FieldLabel>Actor ID</FieldLabel>
				<Input name="actorId" type="text" value={data.actorId} />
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
					<Button>
						{#snippet render({ props })}
							<a {...props} href={hrefFor(data.page - 1)}>Previous</a>
						{/snippet}
					</Button>
				{/if}
				<span class="text-sm text-muted-foreground">Page {data.page} of {data.pageCount}</span>
				{#if data.page < data.pageCount}
					<Button>
						{#snippet render({ props })}
							<a {...props} href={hrefFor(data.page + 1)}>Next</a>
						{/snippet}
					</Button>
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
