<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import FilterInput from "#lib/admin/components/filter-input.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDateTime, formatStatus, matchCount } from "#lib/admin/format.ts";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import Activity01Icon from "@hugeicons/core-free-icons/Activity01Icon";
	import ArchiveIcon from "@hugeicons/core-free-icons/ArchiveIcon";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import Flag01Icon from "@hugeicons/core-free-icons/Flag01Icon";
	import HashIcon from "@hugeicons/core-free-icons/HashIcon";
	import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
	import UserIcon from "@hugeicons/core-free-icons/UserIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let selectedOutcome = $derived(data.outcome);
	let selectedTargetType = $derived(data.targetType);

	type AuditRow = Extract<typeof data.audit, { ok: true }>["value"][number];

	const columns = [
		{ id: "when", label: "When", value: (row: AuditRow) => formatDateTime(row.createdAt) },
		{ id: "action", label: "Action", value: (row: AuditRow) => row.action },
		{ id: "outcome", label: "Outcome", value: (row: AuditRow) => formatStatus(row.outcome) },
		{
			id: "actor",
			label: "Actor",
			value: (row: AuditRow) => row.actorName ?? row.actorId ?? "System",
		},
		{
			id: "target",
			label: "Target",
			value: (row: AuditRow) =>
				row.targetId ? `${formatStatus(row.targetType)} ${row.targetId}` : formatStatus(row.targetType),
		},
		{
			id: "reason",
			label: "Reason",
			value: (row: AuditRow) => row.reason ?? "No reason recorded",
		},
	] as const;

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

<div class="flex flex-col gap-4">
	<PageHeader
		title="Audit trail"
		description="Recorded actions across the console. Filter by action, actor, target, outcome, or date range."
	>
		<Button variant="outline" href="/admin/archive">
			<HugeiconsIcon icon={ArchiveIcon} class="size-4" aria-hidden="true" />
			Archived records
		</Button>
	</PageHeader>

	<FilterBar
		hasActiveFilters={Boolean(data.action) ||
			Boolean(data.outcome) ||
			Boolean(data.targetType) ||
			Boolean(data.targetId) ||
			Boolean(data.actorId) ||
			Boolean(data.from) ||
			Boolean(data.to)}
	>
		<FilterInput
			name="action"
			label="Action"
			icon={Activity01Icon}
			placeholder="placement.end"
			value={data.action}
		/>
		<FilterSelect
			name="outcome"
			label="Outcome"
			icon={Flag01Icon}
			options={outcomeOptions}
			bind:value={selectedOutcome}
			triggerId="outcome"
		/>
		<FilterSelect
			name="targetType"
			label="Target type"
			icon={Layers01Icon}
			options={targetTypeOptions}
			bind:value={selectedTargetType}
			triggerId="targetType"
		/>
		<FilterInput name="targetId" label="Target ID" icon={HashIcon} value={data.targetId} />
		<FilterInput name="actorId" label="Actor ID" icon={UserIcon} value={data.actorId} />
		<FilterInput name="from" label="From" icon={Calendar01Icon} type="date" value={data.from} />
		<FilterInput name="to" label="To" icon={Calendar01Icon} type="date" value={data.to} />
	</FilterBar>

	{#if data.audit.ok}
		{#if data.audit.value.length === 0}
			<FeedbackState
				kind="empty"
				title="No audit records match"
				description="Try a different filter."
			/>
		{:else}
			{#snippet cell(row: AuditRow, columnId: string)}
				{#if columnId === "when"}
					{formatDateTime(row.createdAt)}
				{:else if columnId === "action"}
					<span class="font-mono text-xs font-medium">{row.action}</span>
				{:else if columnId === "outcome"}
					<StatusBadge label={formatStatus(row.outcome)} />
				{:else if columnId === "actor"}
					{row.actorName ?? row.actorId ?? "System"}
					{#if row.actorRole}
						<span class="block text-xs text-muted-foreground">{formatStatus(row.actorRole)}</span>
					{/if}
				{:else if columnId === "target"}
					{formatStatus(row.targetType)}
					{#if row.targetId}
						<span class="block font-mono text-xs break-all text-muted-foreground">{row.targetId}</span>
					{/if}
				{:else if columnId === "reason"}
					{#if row.reason}
						{row.reason}
					{:else}
						<span class="text-muted-foreground">No reason recorded</span>
					{/if}
				{/if}
			{/snippet}

			<FlexibleTable
				rows={data.audit.value}
				{columns}
				rowKey={(row: AuditRow) => row.id}
				{cell}
				label="Audit trail"
				resultLabel={matchCount(data.total, "audit record")}
				manual
				statusColumn="outcome"
			/>
		{/if}

		{#if data.pageCount > 1}
			<div class="flex flex-wrap items-center gap-3">
				{#if data.page > 1}
					<Button variant="outline" href={hrefFor(data.page - 1)}>Previous</Button>
				{/if}
				<span class="text-sm text-muted-foreground tabular-nums">Page {data.page} of {data.pageCount}</span>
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
