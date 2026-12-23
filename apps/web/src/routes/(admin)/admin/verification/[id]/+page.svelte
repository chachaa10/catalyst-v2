<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { settle } from "#lib/settle.ts";
	import { roleVocabulary } from "#lib/features/account/role-vocabulary.ts";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import RotateCcwIcon from "@hugeicons/core-free-icons/RotateCcwIcon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import UserCheck01Icon from "@hugeicons/core-free-icons/UserCheck01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedCompanyManagerId = $state("");
	let selectedNewCompanyManagerId = $state("");
	let busyAssign = $state(false);
	let busyReassign = $state(false);
	const auditorRole = roleVocabulary.auditor;

	const managerOptions = $derived(
		data.managers.ok ? data.managers.value.map((manager) => ({ label: manager.name, value: manager.id })) : [],
	);
</script>

<svelte:head>
	<title>Verification case · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.verificationCase.ok}
		<PageHeader
			title={data.verificationCase.value.companyName}
			description="Verification case for one program and term."
		>
			<Button href="/admin/verification" variant="outline">
				<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4 rtl:-scale-x-100" aria-hidden="true" />
				All cases
			</Button>
		</PageHeader>

		{#if form?.error}
			<p
				class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm text-state-danger-ink"
				role="alert"
			>
				<HugeiconsIcon icon={TriangleAlertIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				<span>{form.error}</span>
			</p>
		{/if}

		<section class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Case facts">
			<div class="flex items-center gap-2.5">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary" aria-hidden="true">
					<HugeiconsIcon icon={ShieldCheckIcon} class="size-4" />
				</span>
				<h2 class="text-base font-semibold">Case details</h2>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<StatusBadge label={formatStatus(data.verificationCase.value.status)} />
				<span class="text-sm text-muted-foreground">
					{data.verificationCase.value.programCode} · {data.verificationCase.value.termCode}
				</span>
			</div>

			<dl class="grid gap-3 sm:grid-cols-2">
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{auditorRole.label}</dt>
					<dd class="mt-1 text-sm">{data.verificationCase.value.company_managerName ?? "Unassigned"}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Age</dt>
					<dd class="mt-1 text-sm tabular-nums">{data.verificationCase.value.ageDays} days</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Submitted</dt>
					<dd class="mt-1 text-sm tabular-nums">
						{data.verificationCase.value.submittedAt ? formatDateTime(data.verificationCase.value.submittedAt) : "Not submitted"}
					</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Decision date</dt>
					<dd class="mt-1 text-sm tabular-nums">
						{data.verificationCase.value.decisionDate ? formatDate(data.verificationCase.value.decisionDate) : "Not decided"}
					</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Reopened</dt>
					<dd class="mt-1 text-sm tabular-nums">
						{data.verificationCase.value.reopenedAt ? formatDateTime(data.verificationCase.value.reopenedAt) : "Never reopened"}
					</dd>
				</div>
			</dl>

			{#if data.verificationCase.value.decisionReason}
				<div>
					<p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Decision reason</p>
					<p class="mt-1 max-w-3xl text-sm">{data.verificationCase.value.decisionReason}</p>
				</div>
			{/if}
		</section>

		{#if data.managers.ok}
			<section class="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Assign case">
				<div class="flex items-center gap-2.5">
					<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-state-info-ink/30 bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UserCheck01Icon} class="size-4" />
					</span>
					<h2 class="text-base font-semibold">Assign</h2>
				</div>
				<p class="text-sm text-muted-foreground">{auditorRole.description}</p>
				{#if managerOptions.length === 0}
					<p class="text-sm text-muted-foreground">No {auditorRole.label} accounts are available.</p>
				{:else}
					<form
						novalidate
						method="POST"
						action="?/assign"
						use:enhance={() => {
							busyAssign = true;

							return async ({ update }) => {
								const outcome = await settle(() => update());
								busyAssign = false;

								if (!outcome.ok) {
									throw outcome.error;
								}
							};
						}}
						class="flex flex-wrap items-end gap-3"
					>
						<input type="hidden" name="caseId" value={data.verificationCase.value.id} />
						<Field>
							<FieldLabel for="companyManagerId">{auditorRole.label}</FieldLabel>
							<Select.Root type="single" name="company_managerId" required bind:value={selectedCompanyManagerId} items={managerOptions}>
								<Select.Trigger id="companyManagerId" aria-label={auditorRole.label}>
									<Select.Value placeholder={`Choose a ${auditorRole.label}`} />
								</Select.Trigger>
								<Select.Content>
									{#each managerOptions as option (option.value)}
										<Select.Item value={option.value}>{option.label}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						</Field>
						<Button type="submit" variant="outline" disabled={busyAssign} aria-busy={busyAssign}>{busyAssign ? "Assigning case…" : "Assign case"}</Button>
					</form>

					<form
						novalidate
						method="POST"
						action="?/reassign"
						use:enhance={() => {
							busyReassign = true;

							return async ({ update }) => {
								const outcome = await settle(() => update());
								busyReassign = false;

								if (!outcome.ok) {
									throw outcome.error;
								}
							};
						}}
						class="flex flex-col gap-3"
					>
						<input type="hidden" name="caseId" value={data.verificationCase.value.id} />
						<Field>
							<FieldLabel for="newCompanyManagerId">New {auditorRole.label}</FieldLabel>
							<Select.Root type="single" name="company_managerId" required bind:value={selectedNewCompanyManagerId} items={managerOptions}>
								<Select.Trigger id="newCompanyManagerId" aria-label={`New ${auditorRole.label}`}>
									<Select.Value placeholder={`Choose a ${auditorRole.label}`} />
								</Select.Trigger>
								<Select.Content>
									{#each managerOptions as option (option.value)}
										<Select.Item value={option.value}>{option.label}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						</Field>
						<Field>
							<FieldLabel for="reason">Reason</FieldLabel>
							<Textarea id="reason" name="reason" required rows={3} />
						</Field>
						<div>
							<Button type="submit" variant="outline" disabled={busyReassign} aria-busy={busyReassign}>{busyReassign ? "Reassigning case…" : "Reassign case"}</Button>
						</div>
					</form>
				{/if}
			</section>
		{:else}
			<FeedbackState
				kind="error"
				title={`${auditorRole.label}s did not load`}
				description={data.managers.message}
			/>
		{/if}

		<section class="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Reopen case">
			<div class="flex items-center gap-2.5">
					<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink" aria-hidden="true">
						<HugeiconsIcon icon={RotateCcwIcon} class="size-4" />
					</span>
					<h2 class="text-base font-semibold">Reopen</h2>
				</div>
			<p class="text-sm text-muted-foreground">Reopening returns this case to the submitted queue.</p>
			<div>
				<ConfirmAction
					action="?/reopen"
					label="Reopen case"
					title="Reopen this case?"
					description="The case returns to the submitted queue with your reason."
					submitLabel="Reopen case"
					fields={{ caseId: data.verificationCase.value.id }}
					reasonLabel="Reason"
					reasonRequired
				/>
			</div>
		</section>
	{:else}
		<FeedbackState
			kind="error"
			title="Case did not load"
			description={data.verificationCase.message}
			href="/admin/verification"
			actionLabel="All cases"
		/>
	{/if}
</div>
