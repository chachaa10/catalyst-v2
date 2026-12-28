<script lang="ts">
	import { enhance } from "$app/forms";
	import { untrack } from "svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import {
		actionFieldErrorsOf,
		actionStringOf,
		isActionRecord,
	} from "#lib/action-payload.ts";
	import {
		formatAdviserBytes,
		formatAdviserDate,
	} from "#lib/features/adviser/work-records.ts";

	import type { ActionData, PageData } from "./$types";

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let busy = $state(false);
	let fileInput = $state<HTMLInputElement | null>(null);
	let selectedKind = $state(untrack(() => data.kinds[0]?.value ?? ""));

	const formRecord = $derived(isActionRecord(form) ? form : undefined);

	const actionError = $derived(
		actionStringOf(formRecord?.["error"]) || undefined
	);

	const actionMessage = $derived(
		actionStringOf(formRecord?.["message"]) || undefined
	);

	const fieldErrors = $derived(actionFieldErrorsOf(formRecord));
	const target = $derived(actionStringOf(formRecord?.["target"]));

	const selectedVariant = $derived(
		target.startsWith("endorsement_letter:")
			? target.slice("endorsement_letter:".length)
			: ""
	);

	const fieldError = (name: string) => fieldErrors[name];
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
		<div
			role="alert"
			class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 p-4 text-sm"
		>
			<p>{data.error}</p>
			<Button href="/adviser/templates" variant="outline" size="sm">Try again</Button>
		</div>
	{:else}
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
						{#each data.templates as template (`${template.kind}:${template.variant ?? ""}:${template.publishedAt}:${template.fileName}`)}
							<li class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
								<div class="min-w-0">
									<p class="font-medium">{template.label} · version {template.version}</p>
									<p class="text-xs text-muted-foreground">
										{template.instructions} · {template.fileName} ({formatAdviserBytes(
											template.sizeBytes
										)}) · published {formatAdviserDate(template.publishedAt)}
									</p>
								</div>
								<Button href={template.downloadHref} size="sm" variant="outline">
									Download
								</Button>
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
			<Card.Content class="flex flex-col gap-4">
				{#if actionMessage}
					<p
						role="status"
						class="rounded-md border border-success/40 bg-success-surface p-3 text-sm"
					>
						{actionMessage}
					</p>
				{/if}

				{#if actionError}
					<p
						role="alert"
						class="rounded-md border border-destructive/40 p-3 text-sm"
					>
						{actionError}
					</p>
				{/if}

				<form
					method="POST"
					action="?/publish"
					enctype="multipart/form-data"
					novalidate
					class="grid gap-4 sm:grid-cols-2"
					use:enhance={() => {
						busy = true;

						return async ({ result, update }) => {
							try {
								await update({ reset: false });

								if (result.type === "success" && fileInput !== null) {
									fileInput.value = "";
								}
							} finally {
								busy = false;
							}
						};
					}}
				>
					<Field.Field data-invalid={Boolean(fieldError("sectionCourseId"))}>
						<Field.FieldLabel for="template-section">Section course</Field.FieldLabel>
						<NativeSelect.Root
							id="template-section"
							name="sectionCourseId"
							value={data.sections[0]?.value ?? ""}
							class="w-full"
						>
							{#each data.sections as section (section.value)}
								<NativeSelect.Option value={section.value}>
									{section.label} · {section.studentCount} students
								</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
						{#if fieldError("sectionCourseId")}
							<Field.FieldError>{fieldError("sectionCourseId")}</Field.FieldError>
						{/if}
					</Field.Field>

					<Field.Field data-invalid={Boolean(fieldError("kind"))}>
						<Field.FieldLabel for="template-kind">Form</Field.FieldLabel>
						<NativeSelect.Root
							id="template-kind"
							name="kind"
							class="w-full"
							bind:value={selectedKind}
						>
							{#each data.kinds as kind (kind.value)}
								<NativeSelect.Option value={kind.value}>{kind.label}</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
						{#if fieldError("kind")}
							<Field.FieldError>{fieldError("kind")}</Field.FieldError>
						{/if}
					</Field.Field>

					{#if selectedKind === "endorsement_letter"}
						<Field.Field class="sm:col-span-2" data-invalid={Boolean(fieldError("variant"))}>
							<Field.FieldLabel for="template-variant">Endorsement variant</Field.FieldLabel>
							<NativeSelect.Root
								id="template-variant"
								name="variant"
								class="w-full"
								value={selectedVariant.length > 0 ? selectedVariant : "general"}
							>
								{#each data.variants as variant (variant.value)}
									<NativeSelect.Option value={variant.value}>
										{variant.label}
									</NativeSelect.Option>
								{/each}
							</NativeSelect.Root>
							{#if fieldError("variant")}
								<Field.FieldError>{fieldError("variant")}</Field.FieldError>
							{/if}
						</Field.Field>
					{/if}

					<Field.Field class="sm:col-span-2" data-invalid={Boolean(fieldError("instructions"))}>
						<Field.FieldLabel for="template-instructions">Instructions</Field.FieldLabel>
						<Textarea id="template-instructions" name="instructions" rows={3} />
						{#if fieldError("instructions")}
							<Field.FieldError>{fieldError("instructions")}</Field.FieldError>
						{/if}
					</Field.Field>

					<Field.Field class="sm:col-span-2" data-invalid={Boolean(fieldError("file"))}>
						<Field.FieldLabel for="template-file">PDF file</Field.FieldLabel>
						<Input
							bind:ref={fileInput}
							id="template-file"
							name="file"
							type="file"
							accept="application/pdf"
						/>
						{#if fieldError("file")}
							<Field.FieldError>{fieldError("file")}</Field.FieldError>
						{/if}
					</Field.Field>

					<div class="sm:col-span-2">
						<Button
							type="submit"
							disabled={busy || data.sections.length === 0}
							aria-busy={busy}
						>
							{busy ? "Publishing template…" : "Publish template"}
						</Button>
					</div>
				</form>
			</Card.Content>
		</Card.Root>
	{/if}
</div>
