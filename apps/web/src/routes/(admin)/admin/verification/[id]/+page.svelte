<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";
	import { Textarea } from "@ui-sdk/svelte/textarea";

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
			<Button>
				{#snippet render({ props })}
					<a {...props} href="/admin/verification">All cases</a>
				{/snippet}
			</Button>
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
						<Field name="company_managerId">
							<FieldLabel>Company manager</FieldLabel>
							<Select name="company_managerId" items={managerOptions} required>
								<SelectTrigger aria-label="Company manager">
									<SelectValue placeholder="Choose a company manager" />
								</SelectTrigger>
								<SelectContent>
									{#each managerOptions as option (option.value)}
										<SelectItem value={option.value}>{option.label}</SelectItem>
									{/each}
								</SelectContent>
							</Select>
						</Field>
						<Button type="submit">Assign case</Button>
					</form>

					<form method="POST" action="?/reassign" use:enhance class="flex flex-col gap-3">
						<input type="hidden" name="caseId" value={data.verificationCase.value.id} />
						<Field name="company_managerId">
							<FieldLabel>New company manager</FieldLabel>
							<Select name="company_managerId" items={managerOptions} required>
								<SelectTrigger aria-label="New company manager">
									<SelectValue placeholder="Choose a company manager" />
								</SelectTrigger>
								<SelectContent>
									{#each managerOptions as option (option.value)}
										<SelectItem value={option.value}>{option.label}</SelectItem>
									{/each}
								</SelectContent>
							</Select>
						</Field>
						<Field name="reason">
							<FieldLabel>Reason</FieldLabel>
							<Textarea name="reason" required rows={3} />
						</Field>
						<div>
							<Button type="submit">Reassign case</Button>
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
