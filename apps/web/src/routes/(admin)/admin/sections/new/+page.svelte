<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import * as Select from "#lib/components/ui/select/index.js";
	import { settle } from "#lib/settle.ts";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import PageHeader from "#lib/features/admin/components/admin-page-header.svelte";
	import {
		initialSectionCreateValues,
		sectionCreateModel,
		sectionCreateSubmitLabel,
		sectionLetterOptions,
		sectionLetterState,
		sectionNextLetter,
	} from "#lib/features/admin/sections-presentation.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	const loaded = $derived(await data.deferred);

	const initialValues = untrack(() => initialSectionCreateValues(loaded));

	let selectedProgramCode = $state(initialValues.programCode);
	let selectedTermCode = $state(initialValues.termCode);
	let selectedLetter = $state(initialValues.sectionLetter);
	let busy = $state(false);

	const letterState = $derived(
		sectionLetterState({
			existingSections: loaded.existingSections,
			programs: loaded.programs,
			selectedProgramCode,
			selectedTermCode,
		})
	);

	const model = $derived(
		sectionCreateModel({
			existingSections: loaded.existingSections,
			programs: loaded.programs,
			selectedLetter,
			selectedProgramCode,
			selectedTermCode,
			terms: loaded.terms,
		})
	);

	$effect(() => {
		const next = sectionNextLetter({
			codesInCombo: letterState.codesInCombo,
			firstFreeLetter: letterState.firstFreeLetter,
			program: letterState.program,
			selectedLetter: untrack(() => selectedLetter),
		});

		untrack(() => {
			if (next !== null) {
				selectedLetter = next;
			}
		});
	});
</script>

<svelte:head>
	<title>New section · Catalyst</title>
</svelte:head>

<div class="flex w-full max-w-3xl flex-col gap-6">
	<PageHeader title="New section" description="Create a class section under a program and term.">
		<Button href="/admin/sections" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			All sections
		</Button>
	</PageHeader>

	{#if form?.error}
		<p
			class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
			role="alert"
		>
			<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{form.error}</span>
		</p>
	{/if}

	<section class="max-w-2xl rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="new-section-title">
		<h2 id="new-section-title" class="text-base font-semibold">Section details</h2>

		<form
			novalidate
			method="POST"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					const outcome = await settle(() => update());
					busy = false;
					if (!outcome.ok) {
						throw outcome.error;
					}
				};
			}}
			class="mt-5 grid gap-4 sm:grid-cols-2"
		>
			<FormField class="sm:col-span-2" id="programCode" label="Program">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root type="single" name="programCode" required bind:value={selectedProgramCode} items={loaded.programs}>
						<Select.Trigger
							{id}
							aria-label="Program"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each loaded.programs as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<FormField class="min-w-0" id="termCode" label="Term">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root type="single" name="termCode" required bind:value={selectedTermCode} items={loaded.terms}>
						<Select.Trigger
							{id}
							aria-label="Term"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value />
						</Select.Trigger>
						<Select.Content>
							{#each loaded.terms as option (option.value)}
								<Select.Item value={option.value}>{option.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<Field>
				<FieldLabel for="sectionLetter">Section letter</FieldLabel>
				<Select.Root type="single" name="sectionLetter" required bind:value={selectedLetter} items={sectionLetterOptions}>
					<Select.Trigger
						id="sectionLetter"
						aria-label="Section letter"
						aria-describedby={model.duplicateMessage === null ? undefined : "section-letter-error"}
					>
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						{#each sectionLetterOptions as option (option.value)}
							<Select.Item value={option.value}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				{#if model.duplicateMessage !== null}
					<p id="section-letter-error" class="text-sm font-medium text-state-danger-ink">
						{model.duplicateMessage}
					</p>
				{/if}
			</Field>

			<div class="rounded-xl border border-border bg-muted/40 px-4 py-3 sm:col-span-2" aria-live="polite">
				<h3 class="text-sm font-semibold">{model.existingHeading}</h3>
				{#if model.existingInCombo.length === 0}
					<p class="mt-2 text-sm text-muted-foreground">No sections yet for this program and term.</p>
				{:else}
					<ul class="mt-3 flex flex-wrap gap-2">
						{#each model.existingInCombo as section (section.code)}
							<li>
								<span class="inline-flex items-center rounded-md border border-border bg-card px-2 py-1 text-sm font-medium tabular-nums">
									{section.code}{section.archived ? " (archived)" : ""}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<div class="rounded-xl border border-border bg-muted/40 px-4 py-3 sm:col-span-2">
				<p class="text-sm font-medium">Generated section code</p>
				<p class="mt-1 text-base font-semibold tabular-nums">
					{model.generatedCodeText}
				</p>
			</div>

			<div class="border-t border-border pt-4 sm:col-span-2">
				<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy || model.isDuplicate} aria-busy={busy}>
					<HugeiconsIcon icon={Add01Icon} data-icon="inline-start" aria-hidden="true" />
					{sectionCreateSubmitLabel(busy)}
				</Button>
			</div>
		</form>
	</section>
</div>
