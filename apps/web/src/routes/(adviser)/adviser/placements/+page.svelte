<script lang="ts">
 import WorkPages from "#lib/features/adviser/work-pages.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import {
		formatAdviserDate,
		formatAdviserMinutes,
	} from "#lib/features/adviser/work-records.ts";

	import type { PageData } from "./$types";

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Placements and work records · OJT Adviser · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h1 class="text-2xl font-semibold">Students and work records</h1>
			<p class="mt-1 text-sm text-muted-foreground">
				Assigned placements, MOA coverage, formal holds, overtime and credit summaries.
			</p>
		</div>
		<Button href="/adviser/war">Open weekly report queue</Button>
	</div>

	{#if data.error}
		<div
			role="alert"
			class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 p-4 text-sm"
		>
			<p>{data.error}</p>
			<Button href="/adviser/placements" variant="outline" size="sm">Try again</Button>
		</div>
	{:else if data.rows.length === 0}
		<Card.Root>
			<Card.Content class="py-6 text-sm text-muted-foreground">
				No students are assigned to your programs yet.
			</Card.Content>
		</Card.Root>
	{:else}
		<div class="flex flex-wrap gap-2">
			<Button variant="outline" href="/adviser/placements/export/pef" data-sveltekit-reload>Download PEF report (Excel)</Button>
			<Button variant="outline" href="/adviser/placements/export/masterlist" data-sveltekit-reload>Download student masterlist (Excel)</Button>
		</div>
		<Card.Root>
			<Card.Content class="p-0">
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head class="ps-4">Student</Table.Head>
							<Table.Head>Company</Table.Head>
							<Table.Head>Official start</Table.Head>
							<Table.Head class="text-right">Target</Table.Head>
							<Table.Head class="text-right">Official credit</Table.Head>
							<Table.Head class="text-right">Remaining</Table.Head>
							<Table.Head class="text-right">Pending overtime</Table.Head>
							<Table.Head class="pe-4 text-right">Actions</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each data.rows as row (row.slug)}
							<Table.Row>
								<Table.Cell class="ps-4">
									<p class="font-medium">{row.studentName}</p>
									<div class="mt-1">
										<StatusBadge label={row.statusLabel} />
{#if row.pendingCompletion}<Button size="sm" href={`/adviser/placements/${row.slug}/completion`}>Review completion</Button>{/if}
									</div>
								</Table.Cell>
								<Table.Cell>{row.companyName}</Table.Cell>
								<Table.Cell>{formatAdviserDate(row.officialStartDate)}</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{formatAdviserMinutes(row.targetMinutes)}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{formatAdviserMinutes(row.officialMinutes)}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{formatAdviserMinutes(row.remainingMinutes)}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{row.pendingOvertimeMinutes} min
								</Table.Cell>
								<Table.Cell class="pe-4 text-right">
									<Button
										href={`/adviser/placements/${row.slug}`}
										size="sm"
										variant="outline"
									>
										Open workspace
									</Button>
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</Card.Content>
		</Card.Root>
	{/if}
	{#if data.students}<WorkPages links={data.students} label="Student pages" />{/if}

	{#if !data.error}
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Shared agreement directory</Card.Title>
				<Card.Description>
					Read-only coverage records shared across placements by agreement reference. Access
					to this directory does not open another student's folder.
				</Card.Description>
			</Card.Header>
			<Card.Content>
				{#if data.sharedCoverages.length === 0}
					<p class="text-sm text-muted-foreground">
						No shared agreements are recorded yet. Use an agreement reference when confirming
						coverage to add one.
					</p>
				{:else}
					<ul class="flex flex-col divide-y divide-border text-sm">
						{#each data.sharedCoverages as coverage (coverage.slug)}
							<li class="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
								<div class="min-w-0">
									<p class="font-medium">
										{coverage.agreementReference} · {coverage.companyName}
									</p>
									<p class="text-xs text-muted-foreground">
										{formatAdviserDate(coverage.coveredFrom)} to
										{coverage.coveredUntil === null
											? "no fixed expiry"
											: formatAdviserDate(coverage.coveredUntil)} ·
										{coverage.coveredWorkplace ?? "All assigned workplaces"} ·
										{coverage.notarized ? "Notarized" : "Not notarized"} ·
										{coverage.statusLabel}
										{#if coverage.verifiedByName}
											· Reviewed by {coverage.verifiedByName}
										{/if}
									</p>
									{#if coverage.notes}
										<p class="text-xs text-muted-foreground">{coverage.notes}</p>
									{/if}
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</Card.Content>
		</Card.Root>
	{/if}
 {#if data.agreements}<WorkPages links={data.agreements} label="Agreement pages" />{/if}
</div>
