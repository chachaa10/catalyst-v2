<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import FilterBar from "#lib/admin/components/filter-bar.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import { formatDate } from "#lib/admin/format.ts";
	import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#lib/components/ui/table/index.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const submitClass =
		"inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";
</script>

<svelte:head>
	<title>Holidays · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="Holidays" description="Non-school days for a term. Add a holiday or remove one that no longer applies.">
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/terms">All terms</a>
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

	<FilterBar search={data.search} searchLabel="Search holidays">
		<Select name="term" items={data.termOptions} defaultValue={data.termId}>
			<SelectTrigger aria-label="Term">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{#each data.termOptions as option (option.value)}
					<SelectItem value={option.value}>{option.label}</SelectItem>
				{/each}
			</SelectContent>
		</Select>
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

				<Field name="name">
					<FieldLabel>Name</FieldLabel>
					<Input name="name" type="text" required placeholder="Foundation Day" />
				</Field>

				<Field name="date">
					<FieldLabel>Date</FieldLabel>
					<Input name="date" type="date" required />
				</Field>

				<div>
					<Button type="submit" class={submitClass}>Add holiday</Button>
				</div>
			</form>
		</section>
	{/if}
</div>
