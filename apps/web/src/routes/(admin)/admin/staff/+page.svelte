<script lang="ts">
	import { Button } from "#lib/components/ui/button/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import FilterBar from "#lib/components/shared/filter-bar.svelte";
	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import Pager from "#lib/components/shared/pager.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import DataTable from "#lib/components/shared/data-table.svelte";
	import { formatDate, formatStatus, matchCount } from "#lib/features/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	type StaffRow = Extract<typeof loaded.staff, { ok: true }>["value"]["rows"][number];

	type ExceptionRow = (typeof loaded.exceptions)[number];

	const columns = [
		{ id: "name", label: "Name", value: (person: StaffRow) => person.name },
		{ id: "email", label: "Email", value: (person: StaffRow) => person.email },
		{ id: "role", label: "Role", value: (person: StaffRow) => formatStatus(person.role) },
		{
			id: "scope",
			label: "Scope",
			value: (person: StaffRow) =>
				person.scopeType ? `${formatStatus(person.scopeType)} · ${person.scopeId ?? "Not set"}` : "Not set",
		},
		{ id: "state", label: "State", value: (person: StaffRow) => formatStatus(person.state) },
		{ id: "deactivated", label: "Deactivated on", value: (person: StaffRow) => formatDate(person.deactivatedAt) },
		{ id: "action", label: "Action", sortable: false, fixed: true, value: (person: StaffRow) => person.name },
	] as const;

	const exceptionColumns = [
		{ id: "name", label: "Name", value: (person: ExceptionRow) => person.name },
		{ id: "email", label: "Email", value: (person: ExceptionRow) => person.email },
		{ id: "role", label: "Role", value: (person: ExceptionRow) => formatStatus(person.role) },
		{ id: "deactivated", label: "Deactivated on", value: (person: ExceptionRow) => formatDate(person.deactivatedAt) },
		{ id: "action", label: "Action", sortable: false, fixed: true, value: (person: ExceptionRow) => person.name },
	] as const;
</script>

<svelte:head>
	<title>Staff accounts · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-4">
	<PageHeader
		title="Staff accounts"
		description="Staff accounts with roles and scopes. Manage access from each row."
	>
		<Button href="/admin/staff/invite" class="min-h-11">
			<HugeiconsIcon icon={UserAdd01Icon} data-icon="inline-start" aria-hidden="true" />
			Invite staff
		</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<FilterBar
		search={data.search}
		searchLabel="Search by name, email, role, or state (optional)"
		searchPlaceholder="Search staff…"
	/>

	{#if loaded.staff.ok}
		{#if loaded.staff.value.total === 0}
			<FeedbackState
				kind="empty"
				title="No staff accounts found"
				description={data.search ? "No staff account matches the search." : "Staff accounts will appear here after you invite someone."}
			/>
		{:else}
			{#snippet cell(person: StaffRow, columnId: string)}
				{#if columnId === "name"}
					<span class="font-medium">{person.name}</span>
				{:else if columnId === "email"}
					{person.email}
				{:else if columnId === "role"}
					<StatusBadge label={formatStatus(person.role)} tone="neutral" />
				{:else if columnId === "scope"}
					{person.scopeType ? `${formatStatus(person.scopeType)} · ${person.scopeId ?? "Not set"}` : "Not set"}
				{:else if columnId === "state"}
					<StatusBadge label={formatStatus(person.state)} />
				{:else if columnId === "deactivated"}
					<span class="tabular-nums">{formatDate(person.deactivatedAt)}</span>
				{:else if columnId === "action"}
					{#if person.id !== data.currentUserId}
						{#if person.state === "deactivated"}
							<ConfirmDialog
								action="?/reactivate"
								label="Reactivate"
								title="Reactivate this staff account?"
								description={`${person.name} can sign in again after reactivation.`}
								submitLabel="Reactivate"
								fields={{ userId: person.id }}
							/>
						{:else}
							<ConfirmDialog
								action="?/deactivate"
								label="Deactivate"
								title="Deactivate this staff account?"
								description={`${person.name} cannot sign in while the account is deactivated.`}
								submitLabel="Deactivate"
								fields={{ userId: person.id }}
								reasonLabel="Reason"
								reasonRequired
								variant="destructive"
							/>
						{/if}
					{:else}
						<StatusBadge label="You" tone="neutral" />
					{/if}
				{/if}
			{/snippet}

			<DataTable
				rows={loaded.staff.value.rows}
				{columns}
				rowKey={(person: StaffRow) => person.id}
				{cell}
				label="Staff accounts"
				resultLabel={matchCount(loaded.staff.value.total, "staff account")}
				manual
				statusColumn="state"
			/>

			<Pager basePath="/admin/staff" search={data.search} page={loaded.staff.value.page} pageCount={loaded.staff.value.pageCount} size={loaded.staff.value.size} />
		{/if}
	{:else}
		<FeedbackState kind="error" title="Staff accounts did not load" description={loaded.staff.message} href="/admin/staff" actionLabel="Retry" />
	{/if}

	<section id="access-exceptions" aria-labelledby="access-exceptions-title" class="flex scroll-mt-6 flex-col gap-4">
		<div class="flex items-center gap-3">
			<span
				class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-warning-soft text-state-warning-ink"
				aria-hidden="true"
			>
				<HugeiconsIcon icon={TriangleAlertIcon} class="size-4.5" />
			</span>
			<div class="min-w-0">
				<h2 id="access-exceptions-title" class="text-base font-semibold">Access exceptions</h2>
				<p class="text-sm text-muted-foreground">
					Deactivated advisers and company auditors cannot sign in. Reactivate an account, or move the work it holds to a new owner.
				</p>
			</div>
		</div>

		{#if loaded.staff.ok}
			{#if loaded.exceptions.length === 0}
				<FeedbackState kind="empty" title="No access exceptions" description="No deactivated adviser or company manager holds access." />
			{:else}
				{#snippet exceptionCell(person: ExceptionRow, columnId: string)}
					{#if columnId === "name"}
						<span class="font-medium">{person.name}</span>
					{:else if columnId === "email"}
						{person.email}
					{:else if columnId === "role"}
						<StatusBadge label={formatStatus(person.role)} tone="neutral" />
					{:else if columnId === "deactivated"}
						<span class="tabular-nums">{formatDate(person.deactivatedAt)}</span>
					{:else if columnId === "action"}
						<ConfirmDialog
							action="?/reactivate"
							label="Reactivate"
							title="Reactivate this staff account?"
							description={`${person.name} can sign in again after reactivation.`}
							submitLabel="Reactivate"
							fields={{ userId: person.id }}
						/>
					{/if}
				{/snippet}

				<DataTable
					rows={loaded.exceptions}
					columns={exceptionColumns}
					rowKey={(person: ExceptionRow) => person.id}
					cell={exceptionCell}
					label="Access exceptions"
					resultLabel={matchCount(loaded.exceptions.length, "access exception")}
					statusColumn="role"
				/>
			{/if}
		{/if}
	</section>
</div>
