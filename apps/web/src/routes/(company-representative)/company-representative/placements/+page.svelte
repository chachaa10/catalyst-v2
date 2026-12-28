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
	<title>Hosted students · Company Representative · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
	<div>
		<h1 class="text-2xl font-semibold">Hosted students</h1>
		<p class="mt-1 text-sm text-muted-foreground">
			Read-only work summaries for confirmed internal interns hosted at your company. External
			placements are never shown here.
		</p>
	</div>

	{#if data.error}
		<div
			role="alert"
			class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 p-4 text-sm"
		>
			<p>{data.error}</p>
			<Button href="/company-representative/placements" variant="outline" size="sm">
				Try again
			</Button>
		</div>
	{:else if data.rows.length === 0}
		<Card.Root>
			<Card.Content class="py-6 text-sm text-muted-foreground">
				No students are hosted at your company yet.
			</Card.Content>
		</Card.Root>
	{:else}
		<Card.Root>
			<Card.Content class="p-0">
				<Table.Root>
					<Table.Header>
						<Table.Row>
							<Table.Head class="ps-4">Student</Table.Head>
							<Table.Head>Program</Table.Head>
							<Table.Head>Position</Table.Head>
							<Table.Head>Branch</Table.Head>
							<Table.Head>Adviser</Table.Head>
							<Table.Head>Official start</Table.Head>
							<Table.Head>Semester end</Table.Head>
							<Table.Head class="text-right">Target</Table.Head>
							<Table.Head class="text-right">Official credit</Table.Head>
							<Table.Head class="text-right">Remaining</Table.Head>
							<Table.Head class="pe-4">Status</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each data.rows as row (row.slug)}
							<Table.Row>
								<Table.Cell class="ps-4 font-medium">{row.studentName}</Table.Cell>
								<Table.Cell>{row.programName}</Table.Cell>
								<Table.Cell>{row.positionTitle}</Table.Cell>
								<Table.Cell>{row.branchName ?? "Not recorded"}</Table.Cell>
								<Table.Cell>{row.adviserName ?? "Not assigned"}</Table.Cell>
								<Table.Cell>{formatAdviserDate(row.officialStartDate)}</Table.Cell>
								<Table.Cell>{formatAdviserDate(row.semesterEndDate)}</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{formatAdviserMinutes(row.targetMinutes)}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{formatAdviserMinutes(row.officialMinutes)}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{formatAdviserMinutes(row.remainingMinutes)}
								</Table.Cell>
								<Table.Cell class="pe-4">
									<StatusBadge label={row.statusLabel} />
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</Card.Content>
		</Card.Root>
	{/if}
	{#if data.students}<WorkPages links={data.students} label="Student pages" />{/if}
</div>
