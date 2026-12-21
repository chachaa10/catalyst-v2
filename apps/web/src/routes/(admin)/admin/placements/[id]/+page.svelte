<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, formatDate, formatStatus } from "#lib/admin/format.ts";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import CalendarClockIcon from "@hugeicons/core-free-icons/CalendarClockIcon";
	import ClipboardListIcon from "@hugeicons/core-free-icons/ClipboardListIcon";
	import TriangleAlertIcon from "@hugeicons/core-free-icons/TriangleAlertIcon";
	import UserCheck01Icon from "@hugeicons/core-free-icons/UserCheck01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import FlexibleTable from "#lib/components/app/flexible-table.svelte";
	import { settle } from "#lib/settle.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedAdviserId = $state("");
	let busyEnd = $state(false);
	let busyReassign = $state(false);

	type EvaluationRow = Extract<typeof data.placement, { ok: true }>["value"]["evaluations"][number];

	const columns = [
		{
			id: "evaluator",
			label: "Evaluator",
			value: (row: EvaluationRow) => formatStatus(row.evaluatorRole),
		},
		{ id: "status", label: "Status", value: (row: EvaluationRow) => formatStatus(row.status) },
	] as const;

</script>

<svelte:head>
	<title>{data.placement.ok ? `${data.placement.value.studentCode} placement` : "Placement"} · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	{#if data.placement.ok}
		<PageHeader
			title={data.placement.value.studentCode}
			description="Placement record for one student at one host company."
		>
			<Button href="/admin/placements" variant="outline">
				<HugeiconsIcon icon={ArrowLeft01Icon} class="size-4 rtl:-scale-x-100" aria-hidden="true" />
				All placements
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

		<section class="flex flex-col gap-5 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Placement facts">
			<div class="flex items-center gap-2.5">
				<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary" aria-hidden="true">
					<HugeiconsIcon icon={Briefcase01Icon} class="size-4" />
				</span>
				<h2 class="text-base font-semibold">Placement details</h2>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<StatusBadge label={formatStatus(data.placement.value.status)} />
				<span class="text-sm text-muted-foreground">{data.placement.value.companyName}</span>
			</div>

			<dl class="grid gap-3 sm:grid-cols-2">
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Student code</dt>
					<dd class="mt-1 text-sm">{data.placement.value.studentCode}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Adviser</dt>
					<dd class="mt-1 text-sm">{data.placement.value.adviserName}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Supervisor</dt>
					<dd class="mt-1 text-sm">{data.placement.value.supervisorName ?? "Not set"}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Starts</dt>
					<dd class="mt-1 text-sm tabular-nums">{formatDate(data.placement.value.startsAt)}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Ends</dt>
					<dd class="mt-1 text-sm tabular-nums">{formatDate(data.placement.value.endsAt)}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Completion</dt>
					<dd class="mt-1 text-sm">{formatStatus(data.placement.value.completionStatus)}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Employer confirmed</dt>
					<dd class="mt-1 text-sm">{data.placement.value.employerConfirmed ? "Yes" : "No"}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Approved hours</dt>
					<dd class="mt-1 text-sm tabular-nums">
						{formatCount(data.placement.value.totals.approvedHours, "hour")} of {formatCount(data.placement.value.totals.courseHours, "course hour")}
					</dd>
				</div>
			</dl>
		</section>

		{#if data.placement.value.evaluations.length > 0}
			<section aria-labelledby="placement-evaluations-title">
				<div class="flex items-center gap-2.5">
					<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-state-info-ink/30 bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={ClipboardListIcon} class="size-4" />
					</span>
					<h2 id="placement-evaluations-title" class="text-base font-semibold">Evaluations</h2>
				</div>
				<div class="mt-3">
					{#snippet cell(evaluation: EvaluationRow, columnId: string)}
						{#if columnId === "evaluator"}
							{formatStatus(evaluation.evaluatorRole)}
						{:else if columnId === "status"}
							<StatusBadge label={formatStatus(evaluation.status)} />
						{/if}
					{/snippet}

					<FlexibleTable
						rows={data.placement.value.evaluations}
						{columns}
						rowKey={(row: EvaluationRow) => row.id}
						{cell}
						label="Placement evaluations"
						statusColumn="status"
					/>
				</div>
			</section>
		{/if}

		{#if data.placement.value.status === "active"}
			<section class="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="End placement">
				<div class="flex items-center gap-2.5">
					<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink" aria-hidden="true">
						<HugeiconsIcon icon={CalendarClockIcon} class="size-4" />
					</span>
					<h2 class="text-base font-semibold">End placement</h2>
				</div>
				<p class="text-sm text-muted-foreground">Ending closes this placement from the effective date.</p>
				<form
					novalidate
					method="POST"
					action="?/end"
					use:enhance={() => {
						busyEnd = true;

						return async ({ update }) => {
							const outcome = await settle(() => update());
							busyEnd = false;

							if (!outcome.ok) {
								throw outcome.error;
							}
						};
					}}
					class="flex max-w-xl flex-col gap-4"
				>
					<input type="hidden" name="placementId" value={data.placement.value.id} />
					<Field>
						<FieldLabel for="effectiveDate">Effective date</FieldLabel>
						<Input id="effectiveDate" name="effectiveDate" type="date" required value={data.today} />
					</Field>
					<Field>
						<FieldLabel for="reason">Reason</FieldLabel>
						<Textarea id="reason" name="reason" required rows={3} />
					</Field>
					<div>
						<Button type="submit" variant="outline" disabled={busyEnd} aria-busy={busyEnd}>{busyEnd ? "Ending placement…" : "End placement"}</Button>
					</div>
				</form>
			</section>
		{/if}

		{#if data.advisers.ok}
			<section class="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-label="Reassign adviser">
				<div class="flex items-center gap-2.5">
					<span class="grid size-9 shrink-0 place-items-center rounded-lg border border-state-info-ink/30 bg-state-info-soft text-state-info-ink" aria-hidden="true">
						<HugeiconsIcon icon={UserCheck01Icon} class="size-4" />
					</span>
					<h2 class="text-base font-semibold">Reassign adviser</h2>
				</div>
				{#if data.adviserOptions.length === 0}
					<p class="text-sm text-muted-foreground">No adviser accounts are available.</p>
				{:else}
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
						class="flex max-w-xl flex-col gap-4"
					>
						<input type="hidden" name="placementId" value={data.placement.value.id} />
						<Field>
							<FieldLabel for="adviserId">New adviser</FieldLabel>
							<Select.Root type="single" name="adviserId" required bind:value={selectedAdviserId} items={data.adviserOptions}>
								<Select.Trigger id="adviserId" aria-label="New adviser">
									<Select.Value placeholder="Choose an adviser" />
								</Select.Trigger>
								<Select.Content>
									{#each data.adviserOptions as option (option.value)}
										<Select.Item value={option.value}>{option.label}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						</Field>
						<Field>
							<FieldLabel for="reassignReason">Reason</FieldLabel>
							<Textarea id="reassignReason" name="reason" required rows={3} />
						</Field>
						<div>
							<Button type="submit" variant="outline" disabled={busyReassign} aria-busy={busyReassign}>{busyReassign ? "Reassigning adviser…" : "Reassign adviser"}</Button>
						</div>
					</form>
				{/if}
			</section>
		{:else}
			<FeedbackState
				kind="error"
				title="Advisers did not load"
				description={data.advisers.message}
			/>
		{/if}
	{:else}
		<FeedbackState
			kind="error"
			title="Placement did not load"
			description={data.placement.message}
			href="/admin/placements"
			actionLabel="All placements"
		/>
	{/if}
</div>
