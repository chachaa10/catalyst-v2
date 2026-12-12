<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatDate } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.js";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedTerm = $state(data.termId);

	const submitClass =
		"inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";
</script>

<svelte:head>
	<title>Holidays · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="Holidays" description="Non-school days for a term. Add a holiday or remove one that no longer applies.">
		<Button variant="outline" href="/admin/terms">All terms</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<FilterBar search={data.search} searchLabel="Search holidays">
		<Select.Root type="single" name="term" bind:value={selectedTerm}>
			<Select.Trigger aria-label="Term">
				<Select.Value />
			</Select.Trigger>
			<Select.Content>
				{#each data.termOptions as option (option.value)}
					<Select.Item value={option.value}>{option.label}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
	</FilterBar>

	{#if data.holidays.ok}
		{#if data.holidays.value.length === 0}
			<FeedbackState kind="empty" title="No holidays" description="No holidays match this term and search." />
		{:else}
			<div class="overflow-x-auto rounded-xl border border-border bg-card">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Date</TableHead>
							<TableHead>Name</TableHead>
							<TableHead>Term</TableHead>
							<TableHead>Action</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{#each data.holidays.value as holiday (holiday.id)}
							<TableRow>
								<TableCell>{formatDate(holiday.dateOnly)}</TableCell>
								<TableCell class="font-medium">{holiday.name}</TableCell>
								<TableCell>{holiday.termCode}</TableCell>
								<TableCell>
									<ConfirmAction
										action="?/remove"
										label="Remove"
										title="Remove this holiday?"
										description="The day will count as a school day again."
										submitLabel="Remove holiday"
										variant="destructive"
										fields={{ id: holiday.id, termId: data.termId }}
									/>
								</TableCell>
							</TableRow>
						{/each}
					</TableBody>
				</Table>
			</div>
		{/if}
	{:else}
		<FeedbackState kind="error" title="Holidays did not load" description={data.holidays.message} href="/admin/holidays" actionLabel="Retry" />
	{/if}

	{#if data.termId !== ""}
		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="add-holiday-title">
			<h2 id="add-holiday-title" class="text-base font-semibold">Add holiday</h2>
			<form method="POST" action="?/add" use:enhance class="mt-4 flex max-w-xl flex-col gap-4">
				<input type="hidden" name="termId" value={data.termId} />

				<Field>
					<FieldLabel for="name">Name</FieldLabel>
					<Input id="name" name="name" type="text" required placeholder="Foundation Day" />
				</Field>

				<Field>
					<FieldLabel for="date">Date</FieldLabel>
					<Input id="date" name="date" type="date" required />
				</Field>

				<div>
					<Button type="submit" class={submitClass}>Add holiday</Button>
				</div>
			</form>
		</section>
	{/if}
</div>
