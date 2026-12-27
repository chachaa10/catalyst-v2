<script lang="ts">
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	import type { ActionData, PageData } from "./$types";

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<svelte:head>
	<title>School forms · OJT Adviser · Catalyst</title>
</svelte:head>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<h1 class="text-2xl font-semibold">School forms</h1>
			<p class="mt-1 text-sm text-muted-foreground">
				Publish the latest endorsement, MOA, acceptance, SCR, Ledger, WAR and PEF templates
				for your section courses.
			</p>
		</div>
		<Button href="/adviser" variant="outline">Back to home</Button>
	</div>

	{#if data.error}
		<Alert.Root variant="destructive">
			<Alert.Title>Could not load school forms</Alert.Title>
			<Alert.Description>{data.error}</Alert.Description>
		</Alert.Root>
	{/if}

	{#if form !== null && "error" in form && form.error}
		<Alert.Root variant="destructive">
			<Alert.Title>That form was not published</Alert.Title>
			<Alert.Description>{form.error}</Alert.Description>
		</Alert.Root>
	{:else if form !== null && "message" in form && form.message}
		<Alert.Root>
			<Alert.Title>School form published</Alert.Title>
			<Alert.Description>{form.message}</Alert.Description>
		</Alert.Root>
	{/if}

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-lg">Published templates</Card.Title>
			<Card.Description>
				Current published version for each form in your assigned section courses.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			{#if data.templates.length === 0}
				<p class="text-sm text-muted-foreground">No templates are published yet.</p>
			{:else}
				<ul class="flex flex-col divide-y divide-border text-sm">
					{#each data.templates as template (template.kind)}
						<li class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
							<div class="min-w-0">
								<p class="font-medium">{template.label} · version {template.version}</p>
								<p class="text-xs text-muted-foreground">
									{template.instructions} · {template.fileName} · published {template.publishedAt}
								</p>
							</div>
							<Button href={template.href} size="sm" variant="outline">Download</Button>
						</li>
					{/each}
				</ul>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title class="text-lg">Publish a template</Card.Title>
			<Card.Description>
				Upload a PDF and choose the section course and form. A new version replaces the
				current template for that section course.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<form method="POST" action="?/publish" enctype="multipart/form-data" class="grid gap-4 sm:grid-cols-2">
				<Field.Field>
					<Field.FieldLabel for="template-section">Section course</Field.FieldLabel>
					<NativeSelect.Root id="template-section" name="sectionCourseId" value={data.sections[0]?.id ?? ""}>
						{#each data.sections as section (section.id)}
							<NativeSelect.Option value={section.id}>
								{section.label} · {section.studentCount} students
							</NativeSelect.Option>
						{/each}
					</NativeSelect.Root>
				</Field.Field>
				<Field.Field>
					<Field.FieldLabel for="template-kind">Form</Field.FieldLabel>
					<NativeSelect.Root id="template-kind" name="kind" value={data.kinds[0]?.value ?? ""}>
						{#each data.kinds as kind (kind.value)}
							<NativeSelect.Option value={kind.value}>{kind.label}</NativeSelect.Option>
						{/each}
					</NativeSelect.Root>
				</Field.Field>
				<Field.Field class="sm:col-span-2">
					<Field.FieldLabel for="template-instructions">Instructions</Field.FieldLabel>
					<Textarea id="template-instructions" name="instructions" rows={3} />
				</Field.Field>
				<Field.Field class="sm:col-span-2">
					<Field.FieldLabel for="template-file">PDF file</Field.FieldLabel>
					<Input id="template-file" name="file" type="file" accept="application/pdf" />
				</Field.Field>
				<div class="sm:col-span-2">
					<Button type="submit" disabled={data.sections.length === 0}>
						Publish template
					</Button>
				</div>
			</form>
		</Card.Content>
	</Card.Root>
</div>
