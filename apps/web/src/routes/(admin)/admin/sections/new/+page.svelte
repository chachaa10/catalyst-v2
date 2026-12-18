<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { settle } from "#lib/settle.ts";
	import { sectionCodeFor } from "@catalyst-v2/core/academics-client";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import PageHeader from "#lib/admin/components/page-header.svelte";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();

	let selectedProgramCode = $state(untrack(() => data.programs[0]?.value ?? ""));
	let selectedTermCode = $state(untrack(() => data.terms[0]?.value ?? ""));
	let selectedLetter = $state("A");
	let busy = $state(false);

	const letterOptions = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => ({
		label: letter,
		value: letter,
	}));

	const selectedProgram = $derived(
		data.programs.find((program) => program.value === selectedProgramCode)
	);

	const selectedTerm = $derived(data.terms.find((term) => term.value === selectedTermCode));

	const existingInCombo = $derived(
		data.existingSections.filter(
			(section) =>
				section.programCode === selectedProgramCode && section.termCode === selectedTermCode
		)
	);

	const codesInCombo = $derived(new Set(existingInCombo.map((section) => section.code.toUpperCase())));

	const generatedCode = $derived(
		selectedProgram
			? sectionCodeFor(selectedProgram.abbreviation, selectedProgram.ojtStartYear, selectedLetter)
			: ""
	);

	const firstFreeLetter = $derived.by(() => {
		if (!selectedProgram) {
			return "";
		}

		for (const option of letterOptions) {
			const code = sectionCodeFor(
				selectedProgram.abbreviation,
				selectedProgram.ojtStartYear,
				option.value
			);

			if (!codesInCombo.has(code)) {
				return option.value;
			}
		}

		return "";
	});

	const isDuplicate = $derived(generatedCode !== "" && codesInCombo.has(generatedCode));

	const existingHeading = $derived(
		selectedProgram && selectedTerm
			? `Existing sections · ${selectedProgram.label} · ${selectedTerm.label}`
			: "Existing sections"
	);

	$effect(() => {
		const freeLetter = firstFreeLetter;
		untrack(() => {
			if (freeLetter === "" || selectedLetter === freeLetter || !selectedProgram) {
				return;
			}

			const currentCode = sectionCodeFor(
				selectedProgram.abbreviation,
				selectedProgram.ojtStartYear,
				selectedLetter
			);

			if (codesInCombo.has(currentCode)) {
				selectedLetter = freeLetter;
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
			<Field class="sm:col-span-2">
				<FieldLabel for="programCode">Program</FieldLabel>
				<Select.Root type="single" name="programCode" required bind:value={selectedProgramCode} items={data.programs}>
					<Select.Trigger id="programCode" aria-label="Program">
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						{#each data.programs as option (option.value)}
							<Select.Item value={option.value}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</Field>

			<Field class="min-w-0">
				<FieldLabel for="termCode">Term</FieldLabel>
				<Select.Root type="single" name="termCode" required bind:value={selectedTermCode} items={data.terms}>
					<Select.Trigger id="termCode" aria-label="Term">
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						{#each data.terms as option (option.value)}
							<Select.Item value={option.value}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</Field>

			<Field>
				<FieldLabel for="sectionLetter">Section letter</FieldLabel>
				<Select.Root type="single" name="sectionLetter" required bind:value={selectedLetter} items={letterOptions}>
					<Select.Trigger
						id="sectionLetter"
						aria-label="Section letter"
						aria-describedby={isDuplicate ? "section-letter-error" : undefined}
					>
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						{#each letterOptions as option (option.value)}
							<Select.Item value={option.value}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				{#if isDuplicate}
					<p id="section-letter-error" class="text-sm font-medium text-state-danger-ink">
						{generatedCode} already exists for this program and term. Choose another letter.
					</p>
				{/if}
			</Field>

			<div class="rounded-xl border border-border bg-muted/40 px-4 py-3 sm:col-span-2" aria-live="polite">
				<h3 class="text-sm font-semibold">{existingHeading}</h3>
				{#if existingInCombo.length === 0}
					<p class="mt-2 text-sm text-muted-foreground">No sections yet for this program and term.</p>
				{:else}
					<ul class="mt-3 flex flex-wrap gap-2">
						{#each existingInCombo as section (section.code)}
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
					{#if selectedProgram}
						{generatedCode}
					{:else}
						Choose a program to preview the code.
					{/if}
				</p>
			</div>

			<div class="border-t border-border pt-4 sm:col-span-2">
				<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy || isDuplicate} aria-busy={busy}>
					<HugeiconsIcon icon={Add01Icon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Creating section…" : "Create section"}
				</Button>
			</div>
		</form>
	</section>
</div>
