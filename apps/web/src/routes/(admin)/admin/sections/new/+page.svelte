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

	let { data, form }: Props = $props();

	let selectedProgramCode = $state(data.programs[0]?.value ?? "");
	let selectedTermCode = $state(data.terms[0]?.value ?? "");

	const submitClass =
		"inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";
</script>

<svelte:head>
	<title>New section · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="New section" description="Create a class section under a program and term.">
		<Button href="/admin/sections" variant="outline">All sections</Button>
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
			<FieldLabel for="code">Section code</FieldLabel>
			<Input id="code" name="code" type="text" required placeholder="BSIT3A" />
		</Field>

		<Field>
			<FieldLabel for="programCode">Program</FieldLabel>
			<Select.Root type="single" name="programCode" bind:value={selectedProgramCode}>
				<Select.Trigger id="programCode">
					<Select.Value />
				</Select.Trigger>
				<Select.Content>
					{#each data.programs as option (option.value)}
						<Select.Item value={option.value}>{option.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</Field>

		<Field>
			<FieldLabel for="termCode">Term</FieldLabel>
			<Select.Root type="single" name="termCode" bind:value={selectedTermCode}>
				<Select.Trigger id="termCode">
					<Select.Value />
				</Select.Trigger>
				<Select.Content>
					{#each data.terms as option (option.value)}
						<Select.Item value={option.value}>{option.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</Field>

		<div>
			<Button type="submit" class={submitClass}>Create section</Button>
		</div>
	</form>
</div>
