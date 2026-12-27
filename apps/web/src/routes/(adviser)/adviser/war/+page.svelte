<script lang="ts">
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Label } from "#lib/components/ui/label/index.js";

	import type { ActionData, PageData } from "./$types";

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let selectedIds = $state<string[]>([]);

	const toggleSelected = (submissionId: string, checked: boolean) => {
		selectedIds = checked
			? [...selectedIds, submissionId]
			: selectedIds.filter((id) => id !== submissionId);
	};
</script>

<svelte:head>
	<title>Weekly report queue · OJT Adviser · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h1 class="text-2xl font-semibold">Weekly report queue</h1>
			<p class="mt-1 text-sm text-muted-foreground">
				Review submitted Sunday to Saturday weekly reports. Recording approves the week and
				establishes deployment from verified Week 1.
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			<Button href="/adviser/placements" variant="outline">Students and folders</Button>
			<Button href="/adviser/reviews" variant="outline">Review hub</Button>
		</div>
	</div>

	{#if data.error}
		<Alert.Root>
			<Alert.Title>Could not load the weekly report queue</Alert.Title>
			<Alert.Description>{data.error}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if form !== null && "error" in form && form.error}
		<Alert.Root variant="destructive">
			<Alert.Title>That action did not complete</Alert.Title>
			<Alert.Description>{form.error}</Alert.Description>
		</Alert.Root>
	{:else if form !== null && "message" in form && form.message}
		<Alert.Root>
			<Alert.Title>Weekly report updated</Alert.Title>
			<Alert.Description>{form.message}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if data.rows.length === 0}
		<Card.Root>
			<Card.Content class="py-6 text-sm text-muted-foreground">
				No weekly reports are waiting for review.
			</Card.Content>
		</Card.Root>
	{:else}
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-lg">Batch review</Card.Title>
				<Card.Description>
					Select the weeks to review together. Returned weeks need a reason of at least five
					characters.
				</Card.Description>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				<form method="POST" action="?/decideBatch" class="flex flex-col gap-3">
					<div class="flex flex-wrap items-center gap-3">
						<Field.Field class="min-w-64 flex-1">
							<Field.FieldLabel for="batch-reason">Reason (optional, required for return)</Field.FieldLabel>
							<Input id="batch-reason" name="reason" placeholder="Reason of at least five characters" />
						</Field.Field>
						<Button type="submit" name="decision" value="record">Record selected</Button>
						<Button type="submit" name="decision" value="return" variant="outline">
							Return selected
						</Button>
					</div>
					{#if selectedIds.length > 0}
						<p class="text-sm text-muted-foreground">
							{selectedIds.length} report{selectedIds.length === 1 ? "" : "s"} selected.
						</p>
					{/if}
					{#each selectedIds as selectedId (selectedId)}
						<input type="hidden" name="submissionIds" value={selectedId} />
					{/each}
				</form>
			</Card.Content>
		</Card.Root>

		<div class="flex flex-col gap-4">
			{#each data.rows as row (row.id)}
				<Card.Root>
					<Card.Content class="flex flex-col gap-4 p-4">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="flex items-start gap-3">
								<Checkbox
									id={`select-${row.id}`}
									checked={selectedIds.includes(row.id)}
									onCheckedChange={(checked) => toggleSelected(row.id, checked === true)}
								/>
								<div>
									<Label class="font-medium" for={`select-${row.id}`}>{row.studentName}</Label>
									<p class="text-xs text-muted-foreground">
										Week starting {row.weekStart} · Revision {row.revision} · Submitted {row.submittedAt}
									</p>
								</div>
							</div>
							<Button href={`/adviser/placements/${row.placementId}`} size="sm" variant="outline">
								Open student workspace
							</Button>
						</div>

						<div class="flex flex-wrap gap-3">
							<form method="POST" action="?/decide" class="flex flex-wrap items-end gap-2">
								<input type="hidden" name="submissionId" value={row.id} />
								<Field.Field class="min-w-36">
									<Field.FieldLabel for={`printed-total-${row.id}`}>Printed total minutes (optional)</Field.FieldLabel>
									<Input id={`printed-total-${row.id}`} name="recordedMinutes" type="number" min="0" step="1" />
								</Field.Field>
								<Field.Field class="min-w-56 flex-1">
									<Field.FieldLabel for={`record-reason-${row.id}`}>Rest-day reason (optional)</Field.FieldLabel>
									<Input id={`record-reason-${row.id}`} name="reason" placeholder="Required when a rest day is missing" />
								</Field.Field>
								<Button type="submit" name="decision" value="record" size="sm">Record week</Button>
							</form>
							<form method="POST" action="?/decide" class="flex flex-wrap items-end gap-2">
								<input type="hidden" name="submissionId" value={row.id} />
								<Field.Field class="min-w-56 flex-1">
									<Field.FieldLabel for={`return-reason-${row.id}`}>Return reason</Field.FieldLabel>
									<Input id={`return-reason-${row.id}`} name="reason" placeholder="Explain the correction" />
								</Field.Field>
								<Button type="submit" name="decision" value="return" size="sm" variant="outline">
									Return week
								</Button>
							</form>
						</div>
					</Card.Content>
				</Card.Root>
			{/each}
		</div>
	{/if}
</div>
