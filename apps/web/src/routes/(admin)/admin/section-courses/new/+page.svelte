<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import PageHeader from "#lib/admin/components/page-header.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedSectionId = $state(data.sections[0]?.value ?? "");
	let selectedCourseCode = $state(data.courses[0]?.value ?? "");
	let selectedAdviserId = $state(data.advisers[0]?.value ?? "");

	const submitClass =
		"inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";
</script>

<svelte:head>
	<title>New section course · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="New section course" description="Assign an adviser to a practicum course for a section.">
		<Button href="/admin/section-courses" variant="outline">All section courses</Button>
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
			<FieldLabel for="sectionId">Section</FieldLabel>
			<Select.Root type="single" name="sectionId" bind:value={selectedSectionId}>
				<Select.Trigger id="sectionId">
					<Select.Value />
				</Select.Trigger>
				<Select.Content>
					{#each data.sections as option (option.value)}
						<Select.Item value={option.value}>{option.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</Field>

		<Field>
			<FieldLabel for="courseCode">Course</FieldLabel>
			<Select.Root type="single" name="courseCode" bind:value={selectedCourseCode}>
				<Select.Trigger id="courseCode">
					<Select.Value />
				</Select.Trigger>
				<Select.Content>
					{#each data.courses as option (option.value)}
						<Select.Item value={option.value}>{option.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</Field>

		<Field>
			<FieldLabel for="adviserId">Adviser</FieldLabel>
			<Select.Root type="single" name="adviserId" bind:value={selectedAdviserId}>
				<Select.Trigger id="adviserId">
					<Select.Value />
				</Select.Trigger>
				<Select.Content>
					{#each data.advisers as option (option.value)}
						<Select.Item value={option.value}>{option.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</Field>

		<div>
			<Button type="submit" class={submitClass}>Create section course</Button>
		</div>
	</form>
</div>
