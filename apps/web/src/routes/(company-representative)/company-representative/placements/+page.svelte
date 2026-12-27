<script lang="ts">
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Table from "#lib/components/ui/table/index.js";

	import type { PageData } from "./$types";

	let { data }: { data: PageData } = $props();

	const hours = (minutes: number | null) =>
		minutes === null
			? "—"
			: `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
</script>

<svelte:head>
	<title>Hosted students · Company Representative · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
	<div>
		<h1 class="text-2xl font-semibold">Hosted students</h1>
		<p class="mt-1 text-sm text-muted-foreground">
			Reconciled work summaries for students hosted at your company. External placements are
			never shown here.
		</p>
	</div>

	{#if data.error}
		<Alert.Root>
			<Alert.Title>Could not load hosted students</Alert.Title>
			<Alert.Description>{data.error}</Alert.Description>
		</Alert.Root>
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
							<Table.Head>Branch</Table.Head>
							<Table.Head>Adviser</Table.Head>
							<Table.Head>Official start</Table.Head>
							<Table.Head class="text-right">Official credit</Table.Head>
							<Table.Head class="text-right">Remaining</Table.Head>
							<Table.Head class="pe-4 text-right">Pending overtime</Table.Head>
						</Table.Row>
					</Table.Header>
					<Table.Body>
						{#each data.rows as row (row.slug)}
							<Table.Row>
								<Table.Cell class="ps-4">
									<p class="font-medium">{row.studentName}</p>
									<p class="text-xs text-muted-foreground">{row.status}</p>
								</Table.Cell>
								<Table.Cell>{row.programName}</Table.Cell>
								<Table.Cell>{row.branchName ?? "Not recorded"}</Table.Cell>
								<Table.Cell>{row.adviserName ?? "Not assigned"}</Table.Cell>
								<Table.Cell>{row.officialStartDate ?? "Not set"}</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{hours(row.officialMinutes)}
								</Table.Cell>
								<Table.Cell class="text-right tabular-nums">
									{hours(row.remainingMinutes)}
								</Table.Cell>
								<Table.Cell class="pe-4 text-right tabular-nums">
									{row.pendingOvertimeMinutes} min
								</Table.Cell>
							</Table.Row>
						{/each}
					</Table.Body>
				</Table.Root>
			</Card.Content>
		</Card.Root>
	{/if}
</div>
