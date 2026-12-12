<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";

	import PageHeader from "#lib/admin/components/page-header.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { form }: Props = $props();

	const stateOptions = [
		{ label: "Planned", value: "planned" },
		{ label: "Active", value: "active" },
		{ label: "Closed", value: "closed" },
	];
</script>

<svelte:head>
	<title>New term · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="New term" description="Create a school term with its start and end dates.">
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

	<form method="POST" use:enhance class="flex max-w-xl flex-col gap-4 rounded-xl border border-border bg-card p-5">
		<Field name="name">
			<FieldLabel>Name</FieldLabel>
			<Input name="name" type="text" required placeholder="2026-2027 First Semester" />
		</Field>

		<Field name="code">
			<FieldLabel>Code</FieldLabel>
			<Input name="code" type="text" required placeholder="2026-1" />
		</Field>

		<Field name="startsAt">
			<FieldLabel>Start date</FieldLabel>
			<Input name="startsAt" type="date" required />
		</Field>

		<Field name="endsAt">
			<FieldLabel>End date</FieldLabel>
			<Input name="endsAt" type="date" required />
		</Field>

		<Field name="state">
			<FieldLabel>State</FieldLabel>
			<Select name="state" items={stateOptions} defaultValue="planned">
				<SelectTrigger>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{#each stateOptions as option (option.value)}
						<SelectItem value={option.value}>{option.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
		</Field>

		<div>
			<Button
				type="submit"
				class="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
			>
				Create term
			</Button>
		</div>
	</form>
</div>
