<script lang="ts">
	import { page } from "$app/state";
	import { settle } from "#lib/settle.ts";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import { Button } from "#lib/components/ui/button/index.js";

	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FilterBar from "#lib/components/shared/filter-bar.svelte";
	import FilterInput from "#lib/components/shared/filter-input.svelte";
	import FilterSelect from "#lib/components/shared/filter-select.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import {
		auditFilterValues,
		auditListView,
		auditRowKey,
		syncAuditFilterValues,
	} from "#lib/features/admin/audit-presentation.ts";
	import type { AuditRecord } from "#lib/features/admin/audit-presentation.ts";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import Activity01Icon from "@hugeicons/core-free-icons/Activity01Icon";
	import ArchiveIcon from "@hugeicons/core-free-icons/ArchiveIcon";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import Flag01Icon from "@hugeicons/core-free-icons/Flag01Icon";
	import HashIcon from "@hugeicons/core-free-icons/HashIcon";
	import Layers01Icon from "@hugeicons/core-free-icons/Layers01Icon";
	import UserIcon from "@hugeicons/core-free-icons/UserIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";
	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	const loaded = $derived(await data.deferred);

	let busy = $state(false);
	let problem = $state("");
	let exported = $state(false);

	const download = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
		event.preventDefault();
		const form = event.currentTarget;
		busy = true;
		problem = "";
		exported = false;

		const result = await settle(async () => {
			const response = await fetch(form.action, { method: "POST", body: new FormData(form) });

			if (!response.ok || !response.headers.get("content-type")?.startsWith("text/csv")) {
				return response.status === 400 ? "Enter an export reason of up to 500 characters." : "Could not export the audit trail. Refresh and try again.";
			}

			const blob = await response.blob();
			const link = document.createElement("a");
			link.href = URL.createObjectURL(blob);
			link.download = "audit.csv";
			link.click();
			URL.revokeObjectURL(link.href);

			return "";
		});

		problem = result.ok ? result.value : "Could not download the audit trail.";
		exported = problem === "";
		busy = false;
	};

	const view = $derived(auditListView({ ...data, ...loaded }));

	let selectedFilters = $state(untrack(() => auditFilterValues(data)));

	$effect(() => {
		const next = auditFilterValues(data);
		untrack(() => {
			selectedFilters = syncAuditFilterValues(selectedFilters, next);
		});
	});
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
		hasActiveFilters={view.hasActiveFilters}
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
			options={view.outcomeOptions}
			bind:value={selectedFilters.outcome}
			triggerId="outcome"
		/>
		<FilterSelect
			name="targetType"
			label="Target type"
			icon={Layers01Icon}
			options={view.targetTypeOptions}
			bind:value={selectedFilters.targetType}
			triggerId="targetType"
		/>
		<FilterInput name="targetId" label="Target ID" icon={HashIcon} value={data.targetId} />
		<FilterInput name="actorId" label="Actor ID" icon={UserIcon} value={data.actorId} />
		<FilterInput name="from" label="From" icon={Calendar01Icon} type="date" value={data.from} />
		<FilterInput name="to" label="To" icon={Calendar01Icon} type="date" value={data.to} />
	</FilterBar>

	<form method="POST" action={"/admin/audit/export" + page.url.search} onsubmit={download} class="flex flex-wrap items-end gap-3">
		<div class="grid flex-1 gap-2">
			<Label for="export-reason">Reason for export</Label>
			<Input id="export-reason" name="reason" maxlength={500} required />
		</div>
		<Button type="submit" disabled={busy} aria-busy={busy}>{busy ? "Exporting…" : "Export filtered CSV"}</Button>
	</form>
	{#if problem}<p role="alert">{problem}</p>{:else if exported}<p role="status">Downloaded the filtered audit trail as audit.csv.</p>{/if}

	{#if loaded.audit.ok}
		{#if view.rows.length === 0}
			<FeedbackState
				kind="empty"
				title="No audit records match"
				description="Try a different filter."
			/>
		{:else}
			{#snippet cell(row: AuditRecord, columnId: string)}
				{@const entry = view.cell(row, columnId)}
				{#if entry.kind === "text"}
					{entry.text}
				{:else if entry.kind === "code"}
					<span class="font-mono text-xs font-medium">{entry.text}</span>
				{:else if entry.kind === "status"}
					<StatusBadge label={entry.label} />
				{:else if entry.kind === "actor"}
					{entry.name}
					{#if entry.role}
						<span class="block text-xs text-muted-foreground">{entry.role}</span>
					{/if}
				{:else if entry.kind === "target"}
					{entry.typeLabel}
					{#if entry.targetId}
						<span class="block font-mono text-xs break-all text-muted-foreground">{entry.targetId}</span>
					{/if}
				{:else if entry.kind === "reason"}
					{#if entry.empty}
						<span class="text-muted-foreground">{entry.text}</span>
					{:else}
						{entry.text}
					{/if}
				{/if}
			{/snippet}

			<DataTable
				rows={view.rows}
				columns={view.columns}
				rowKey={auditRowKey}
				{cell}
				label="Audit trail"
				resultLabel={view.resultLabel}
				manual
				statusColumn="outcome"
			/>
		{/if}

		{#if view.pageCount > 1}
			<div class="flex flex-wrap items-center gap-3">
				{#if view.previousHref}
					<Button variant="outline" href={view.previousHref}>Previous</Button>
				{/if}
				<span class="text-sm text-muted-foreground tabular-nums">Page {view.page} of {view.pageCount}</span>
				{#if view.nextHref}
					<Button variant="outline" href={view.nextHref}>Next</Button>
				{/if}
			</div>
		{/if}
	{:else}
		<FeedbackState
			kind="error"
			title="Audit trail did not load"
			description={loaded.audit.message}
			href="/admin/audit"
			actionLabel="Retry"
		/>
	{/if}
</div>
