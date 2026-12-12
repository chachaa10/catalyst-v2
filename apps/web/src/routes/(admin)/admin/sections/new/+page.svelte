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

	let { data, form }: Props = $props();

	const submitClass =
		"inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90";
</script>

<svelte:head>
	<title>New section · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader title="New section" description="Create a class section under a program and term.">
		<Button>
			{#snippet render({ props })}
				<a {...props} href="/admin/sections">All sections</a>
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
		<Field name="code">
			<FieldLabel>Section code</FieldLabel>
			<Input name="code" type="text" required placeholder="BSIT3A" />
		</Field>

		<Field name="programCode">
			<FieldLabel>Program</FieldLabel>
			<Select name="programCode" items={data.programs} defaultValue={data.programs[0]?.value ?? ""}>
				<SelectTrigger>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{#each data.programs as option (option.value)}
						<SelectItem value={option.value}>{option.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
		</Field>

		<Field name="termCode">
			<FieldLabel>Term</FieldLabel>
			<Select name="termCode" items={data.terms} defaultValue={data.terms[0]?.value ?? ""}>
				<SelectTrigger>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{#each data.terms as option (option.value)}
						<SelectItem value={option.value}>{option.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
		</Field>

		<div>
			<Button type="submit" class={submitClass}>Create section</Button>
		</div>
	</form>
</div>
