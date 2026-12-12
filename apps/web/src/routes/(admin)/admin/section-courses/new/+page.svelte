<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";

	import PageHeader from "#lib/admin/components/page-header.svelte";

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
	<title>New section course · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="New section course" description="Assign an adviser to a practicum course for a section.">
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/section-courses">All section courses</a>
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
		<Field name="sectionId">
			<FieldLabel>Section</FieldLabel>
			<Select name="sectionId" items={data.sections} defaultValue={data.sections[0]?.value ?? ""}>
				<SelectTrigger>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{#each data.sections as option (option.value)}
						<SelectItem value={option.value}>{option.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
		</Field>

		<Field name="courseCode">
			<FieldLabel>Course</FieldLabel>
			<Select name="courseCode" items={data.courses} defaultValue={data.courses[0]?.value ?? ""}>
				<SelectTrigger>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{#each data.courses as option (option.value)}
						<SelectItem value={option.value}>{option.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
		</Field>

		<Field name="adviserId">
			<FieldLabel>Adviser</FieldLabel>
			<Select name="adviserId" items={data.advisers} defaultValue={data.advisers[0]?.value ?? ""}>
				<SelectTrigger>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{#each data.advisers as option (option.value)}
						<SelectItem value={option.value}>{option.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
		</Field>

		<div>
			<Button type="submit" class={submitClass}>Create section course</Button>
		</div>
	</form>
</div>
