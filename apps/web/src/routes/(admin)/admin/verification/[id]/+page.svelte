<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedCompanyManagerId = $state("");
	let selectedNewCompanyManagerId = $state("");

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
			<Button href="/admin/verification" variant="outline">All cases</Button>
		</PageHeader>

		{#if form?.error}
			<p
				class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
				role="alert"
			>
				{form.error}
			</p>
		{/if}

		<section class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4" aria-label="Case facts">
			<div class="flex flex-wrap items-center gap-2">
				<StatusBadge label={formatStatus(data.verificationCase.value.status)} />
				<span class="text-sm text-muted-foreground">
					{data.verificationCase.value.programCode} · {data.verificationCase.value.termCode}
				</span>
			</div>

			<dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Company manager</dt>
					<dd class="mt-1 text-sm">{data.verificationCase.value.company_managerName ?? "Unassigned"}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Age</dt>
					<dd class="mt-1 text-sm">{data.verificationCase.value.ageDays} days</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Submitted</dt>
					<dd class="mt-1 text-sm">
						{data.verificationCase.value.submittedAt ? formatDateTime(data.verificationCase.value.submittedAt) : "Not submitted"}
					</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Decision date</dt>
					<dd class="mt-1 text-sm">
						{data.verificationCase.value.decisionDate ? formatDate(data.verificationCase.value.decisionDate) : "Not decided"}
					</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Reopened</dt>
					<dd class="mt-1 text-sm">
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
			<section class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4" aria-label="Assign case">
				<h2 class="text-base font-semibold">Assign</h2>
				{#if managerOptions.length === 0}
					<p class="text-sm text-muted-foreground">No company manager accounts are available.</p>
				{:else}
					<form method="POST" action="?/assign" use:enhance class="flex flex-wrap items-end gap-3">
						<input type="hidden" name="caseId" value={data.verificationCase.value.id} />
						<Field>
							<FieldLabel for="companyManagerId">Company manager</FieldLabel>
							<Select.Root type="single" name="company_managerId" required bind:value={selectedCompanyManagerId}>
								<Select.Trigger id="companyManagerId" aria-label="Company manager">
									<Select.Value placeholder="Choose a company manager" />
								</Select.Trigger>
								<Select.Content>
									{#each managerOptions as option (option.value)}
										<Select.Item value={option.value}>{option.label}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						</Field>
						<Button type="submit" variant="outline">Assign case</Button>
					</form>

					<form method="POST" action="?/reassign" use:enhance class="flex flex-col gap-3">
						<input type="hidden" name="caseId" value={data.verificationCase.value.id} />
						<Field>
							<FieldLabel for="newCompanyManagerId">New company manager</FieldLabel>
							<Select.Root type="single" name="company_managerId" required bind:value={selectedNewCompanyManagerId}>
								<Select.Trigger id="newCompanyManagerId" aria-label="New company manager">
									<Select.Value placeholder="Choose a company manager" />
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
							<Button type="submit" variant="outline">Reassign case</Button>
						</div>
					</form>
				{/if}
			</section>
		{:else}
			<FeedbackState
				kind="error"
				title="Company managers did not load"
				description={data.managers.message}
			/>
		{/if}

		<section class="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-4" aria-label="Reopen case">
			<h2 class="text-base font-semibold">Reopen</h2>
			<p class="text-sm text-muted-foreground">Reopening returns this case to the submitted queue.</p>
			<div>
				<ConfirmAction
					action="?/reopen"
					label="Reopen case"
					title="Reopen this case?"
					description="The case returns to the submitted queue with your reason on record."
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
