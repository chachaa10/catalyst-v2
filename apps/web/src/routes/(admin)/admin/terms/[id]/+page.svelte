<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import FeedbackState from "#lib/admin/components/feedback-state.svelte";
	import PageHeader from "#lib/admin/components/page-header.svelte";
	import StatusBadge from "#lib/admin/components/status-badge.svelte";
	import { formatCount, formatDate, formatDateTime, formatStatus } from "#lib/admin/format.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedState = $state(data.term.ok ? data.term.value.state : "");

	const stateOptions = [
		{ label: "Planned", value: "planned" },
		{ label: "Active", value: "active" },
		{ label: "Closed", value: "closed" },
	];

	const submitClass =
		"inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";
</script>

<svelte:head>
	<title>{data.term.ok ? data.term.value.name : "Term"} · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title={data.term.ok ? data.term.value.name : "Term"}
		description={data.term.ok ? `${data.term.value.code} · ${formatDate(data.term.value.startsAt)} to ${formatDate(data.term.value.endsAt)}.` : "Term details did not load."}
	>
		<Button href="/admin/terms" variant="outline">All terms</Button>
		<Button href="/admin/holidays" variant="outline">Holidays</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	{#if data.term.ok}
		{@const term = data.term.value}
		<section class="rounded-xl border border-border bg-card px-4 py-4" aria-label="Term summary">
			<div class="flex flex-wrap items-center gap-3">
				{#if term.archived}
					<StatusBadge label="Archived" tone="neutral" />
				{:else}
					<StatusBadge label={formatStatus(term.state)} />
				{/if}
				<span class="text-sm text-muted-foreground">{formatCount(term.sectionCount, "section")}</span>
				<span class="text-sm text-muted-foreground">{formatCount(term.courseCount, "course")}</span>
				<span class="text-sm text-muted-foreground">{formatCount(term.studentCount, "student")}</span>
			</div>
			<p class="mt-3 text-sm text-muted-foreground">
				Created {formatDateTime(term.createdAt)}. Updated {formatDateTime(term.updatedAt)}.
			</p>
		</section>

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="edit-term-title">
			<h2 id="edit-term-title" class="text-base font-semibold">Edit term</h2>
			<form method="POST" action="?/update" use:enhance class="mt-4 flex flex-col gap-4">
				<Field>
					<FieldLabel for="name">Name</FieldLabel>
					<Input id="name" name="name" type="text" required value={term.name} />
				</Field>

				<Field>
					<FieldLabel for="code">Code</FieldLabel>
					<Input id="code" name="code" type="text" required value={term.code} />
				</Field>

				<Field>
					<FieldLabel for="startsAt">Start date</FieldLabel>
					<Input id="startsAt" name="startsAt" type="date" required value={term.startsDate} />
				</Field>

				<Field>
					<FieldLabel for="endsAt">End date</FieldLabel>
					<Input id="endsAt" name="endsAt" type="date" required value={term.endsDate} />
				</Field>

				<div>
					<Button type="submit" class={submitClass}>Save term</Button>
				</div>
			</form>
		</section>

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="state-term-title">
			<h2 id="state-term-title" class="text-base font-semibold">State</h2>
			<form method="POST" action="?/state" use:enhance class="mt-4 flex flex-col gap-4">
				<Field>
					<FieldLabel for="state">State</FieldLabel>
					<Select.Root type="single" name="state" bind:value={selectedState}>
						<Select.Trigger id="state">
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each stateOptions as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</Field>

				<Field>
					<FieldLabel for="note">Note</FieldLabel>
					<Textarea id="note" name="note" rows={2} placeholder="Optional note for the audit log" />
				</Field>

				<div>
					<Button type="submit" class={submitClass}>Set state</Button>
				</div>
			</form>
		</section>

		<section class="rounded-xl border border-border bg-card p-5" aria-labelledby="archive-term-title">
			<h2 id="archive-term-title" class="text-base font-semibold">Archive</h2>
			<p class="mt-1 text-sm text-muted-foreground">
				Archiving hides the term from active lists. You can restore it later.
			</p>
			<div class="mt-4">
				{#if term.archived}
					<ConfirmAction
						action="?/restore"
						label="Restore term"
						title="Restore this term?"
						description="The term will return to active lists."
						submitLabel="Restore term"
						reasonLabel="Reason"
					/>
				{:else}
					<ConfirmAction
						action="?/archive"
						label="Archive term"
						title="Archive this term?"
						description="The term will be hidden from active lists."
						submitLabel="Archive term"
						reasonLabel="Reason"
						reasonRequired={true}
						variant="destructive"
					/>
				{/if}
			</div>
		</section>
	{:else}
		<FeedbackState kind="error" title="Term did not load" description={data.term.message} href="/admin/terms" actionLabel="All terms" />
	{/if}
</div>
