<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";
	import { Textarea } from "@ui-sdk/svelte/textarea";

	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, formatDate, formatStatus } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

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
			<Button>
				{#snippet render({ props })}
					<a {...props} href="/admin/placements">All placements</a>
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

		<section class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4" aria-label="Placement facts">
			<div class="flex flex-wrap items-center gap-2">
				<StatusBadge label={formatStatus(data.placement.value.status)} />
				<span class="text-sm text-muted-foreground">{data.placement.value.companyName}</span>
			</div>

			<dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2">
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Student code</dt>
					<dd class="mt-1 text-sm">{data.placement.value.studentCode}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Adviser</dt>
					<dd class="mt-1 text-sm">{data.placement.value.adviserName}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Supervisor</dt>
					<dd class="mt-1 text-sm">{data.placement.value.supervisorName ?? "Not set"}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Starts</dt>
					<dd class="mt-1 text-sm">{formatDate(data.placement.value.startsAt)}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Ends</dt>
					<dd class="mt-1 text-sm">{formatDate(data.placement.value.endsAt)}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Completion</dt>
					<dd class="mt-1 text-sm">{formatStatus(data.placement.value.completionStatus)}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Employer confirmed</dt>
					<dd class="mt-1 text-sm">{data.placement.value.employerConfirmed ? "Yes" : "No"}</dd>
				</div>
				<div>
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Approved hours</dt>
					<dd class="mt-1 text-sm">
						{formatCount(data.placement.value.totals.approvedHours, "hour")} of {formatCount(data.placement.value.totals.courseHours, "course hour")}
					</dd>
				</div>
			</dl>
		</section>

		{#if data.placement.value.evaluations.length > 0}
			<section aria-labelledby="placement-evaluations-title">
				<h2 id="placement-evaluations-title" class="text-base font-semibold">Evaluations</h2>
				<div class="mt-3 overflow-x-auto rounded-xl border border-border bg-card">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Evaluator</TableHead>
								<TableHead>Status</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{#each data.placement.value.evaluations as evaluation (evaluation.id)}
								<TableRow>
									<TableCell>{formatStatus(evaluation.evaluatorRole)}</TableCell>
									<TableCell><StatusBadge label={formatStatus(evaluation.status)} /></TableCell>
								</TableRow>
							{/each}
						</TableBody>
					</Table>
				</div>
			</section>
		{/if}

		{#if data.placement.value.status === "active"}
			<section class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4" aria-label="End placement">
				<h2 class="text-base font-semibold">End placement</h2>
				<p class="text-sm text-muted-foreground">Ending closes this placement from the effective date.</p>
				<form method="POST" action="?/end" use:enhance class="flex max-w-xl flex-col gap-4">
					<input type="hidden" name="placementId" value={data.placement.value.id} />
					<Field name="effectiveDate">
						<FieldLabel>Effective date</FieldLabel>
						<Input name="effectiveDate" type="date" required value={data.today} />
					</Field>
					<Field name="reason">
						<FieldLabel>Reason</FieldLabel>
						<Textarea name="reason" required rows={3} />
					</Field>
					<div>
						<Button type="submit">End placement</Button>
					</div>
				</form>
			</section>
		{/if}

		{#if data.advisers.ok}
			<section class="flex flex-col gap-4 rounded-xl border border-border bg-card px-4 py-4" aria-label="Reassign adviser">
				<h2 class="text-base font-semibold">Reassign adviser</h2>
				{#if data.adviserOptions.length === 0}
					<p class="text-sm text-muted-foreground">No adviser accounts are available.</p>
				{:else}
					<form method="POST" action="?/reassign" use:enhance class="flex max-w-xl flex-col gap-4">
						<input type="hidden" name="placementId" value={data.placement.value.id} />
						<Field name="adviserId">
							<FieldLabel>New adviser</FieldLabel>
							<Select name="adviserId" items={data.adviserOptions} required>
								<SelectTrigger aria-label="New adviser">
									<SelectValue placeholder="Choose an adviser" />
								</SelectTrigger>
								<SelectContent>
									{#each data.adviserOptions as option (option.value)}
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
							<Button type="submit">Reassign adviser</Button>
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
