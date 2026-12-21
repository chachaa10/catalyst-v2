<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import Layers02Icon from "@hugeicons/core-free-icons/Layers02Icon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterSelect from "#lib/admin/components/filter-select.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { formatStatus } from "#lib/admin/format.ts";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedGroup = $derived(data.group);

	let busy = $state(false);

	const allowedFor = (role: string, action: string) =>
		data.matrix.ok
			? (data.matrix.value.find((row) => row.role === role && row.action === action)?.allowed ?? false)
			: false;

	const columns = $derived([
		{ id: "action", label: "Action", fixed: true, sortable: false, value: (action: string) => formatStatus(action) },
		...data.roles.map((role) => ({
			id: role,
			label: formatStatus(role),
			sortable: false,
			value: (action: string) => (allowedFor(role, action) ? "Allowed" : "Not allowed"),
		})),
	]);
</script>

<svelte:head>
	<title>Permission matrix · Admin · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-5">
	<PageHeader
		title="Permission matrix"
		description="Choose a resource group, then set which actions each role may perform. Changes apply only to the selected group."
	/>

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<section
		class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6"
		aria-label="Permission matrix"
	>
		<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-border pb-4">
			<div class="flex min-w-0 items-center gap-3">
				<div class="min-w-0">
					<h2 class="text-base font-semibold text-foreground">Resource group</h2>
					<p class="mt-0.5 text-[13px] text-muted-foreground">{formatStatus(data.group)}</p>
				</div>
			</div>

			<form novalidate method="GET" class="flex items-center gap-2">
				<span class="text-xs font-medium text-muted-foreground">Switch group</span>
				<FilterSelect
					name="group"
					label="Switch group"
					icon={Layers02Icon}
					options={data.groups}
					bind:value={selectedGroup}
					triggerId="group"
					defaultValue={data.groups[0]?.value ?? ""}
				/>
			</form>
		</div>

		{#if data.matrix.ok}
			<form novalidate method="POST" use:enhance={() => { busy = true; return async ({ update }) => { const outcome = await settle(() => update()); busy = false; if (!outcome.ok) { throw outcome.error; } }; }} class="flex flex-col gap-4">
				<input type="hidden" name="group" value={data.group} />

				{#snippet cell(action: string, columnId: string)}
					{#if columnId === "action"}
						<span class="font-medium">{formatStatus(action)}</span>
					{:else}
						<Checkbox
							name="cell"
							value={`${columnId}:${data.group}:${action}`}
							checked={allowedFor(columnId, action)}
							aria-label={`${formatStatus(columnId)} may ${formatStatus(action)} ${formatStatus(data.group)}`}
						/>
					{/if}
				{/snippet}

				<FlexibleTable
					rows={data.actions}
					{columns}
					rowKey={(action: string) => action}
					{cell}
					label="Permissions"
					locked
				/>

				<div class="flex justify-end border-t border-border pt-4">
					<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
						<HugeiconsIcon icon={ShieldCheckIcon} data-icon="inline-start" aria-hidden="true" />
						{busy ? "Saving permissions…" : `Save ${formatStatus(data.group)} permissions`}
					</Button>
				</div>
			</form>
		{:else}
			<FeedbackState
				kind="error"
				title="Permissions did not load"
				description={data.matrix.message}
				href={`/admin/permissions?group=${data.group}`}
				actionLabel="Retry"
			/>
		{/if}
	</section>
</div>
