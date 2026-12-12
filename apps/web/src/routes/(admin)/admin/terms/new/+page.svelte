<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import PageHeader from "#lib/admin/components/page-header.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { form }: Props = $props();

	let selectedState = $state("planned");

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
		<Button href="/admin/terms" variant="outline">All terms</Button>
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
		<Field>
			<FieldLabel for="name">Name</FieldLabel>
			<Input id="name" name="name" type="text" required placeholder="2026-2027 First Semester" />
		</Field>

		<Field>
			<FieldLabel for="code">Code</FieldLabel>
			<Input id="code" name="code" type="text" required placeholder="2026-1" />
		</Field>

		<Field>
			<FieldLabel for="startsAt">Start date</FieldLabel>
			<Input id="startsAt" name="startsAt" type="date" required />
		</Field>

		<Field>
			<FieldLabel for="endsAt">End date</FieldLabel>
			<Input id="endsAt" name="endsAt" type="date" required />
		</Field>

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
