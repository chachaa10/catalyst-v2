<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldDescription, FieldError, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { settle } from "#lib/settle.ts";
	import { overlapsAnyTerm, termIdentityFor, termOverlapMessage, termRangeTooShort, termRangeTooShortMessage } from "@catalyst-v2/core/academics-client";
	import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import PageHeader from "#lib/admin/components/page-header.svelte";

	import type { TermSemester } from "@catalyst-v2/core/academics-client";

	import type { PageData } from "./$types";

	interface Props {
		data: PageData;
		form: { error?: string; fieldErrors?: Record<string, string> } | null;
	}

	let { data, form }: Props = $props();

	let selectedState = $state("planned");
	let selectedSemester = $state("first");
	let startsAt = $state("");
	let endsAt = $state("");
	let busy = $state(false);
	let submittedValues: Record<string, string> = $state({});

	const stateOptions = [
		{ label: "Planned", value: "planned" },
		{ label: "Active", value: "active" },
	];

	const semesterOptions: { label: string; value: TermSemester }[] = [
		{ label: "First Semester", value: "first" },
		{ label: "Second Semester", value: "second" },
		{ label: "Mid Year", value: "summer" },
	];

	const validSemester = $derived(
		semesterOptions.find((option) => option.value === selectedSemester)?.value
	);

	const identity = $derived(validSemester ? termIdentityFor(startsAt, validSemester) : null);

	const rangeTooShort = $derived(startsAt !== "" && endsAt !== "" && termRangeTooShort(startsAt, endsAt));

	const overlapError = $derived(overlapsAnyTerm(startsAt, endsAt, data.termRanges));

	const dateErrorId = $derived.by(() => {
		if (rangeTooShort) {
			return "endsAt-range-error";
		}

		if (overlapError) {
			return "endsAt-overlap-error";
		}

		return null;
	});

	const currentValues: Record<string, string> = $derived({
		startsAt,
		endsAt,
		semester: selectedSemester,
		state: selectedState,
	});

	const fieldErrors = $derived.by(() => {
		const errors = form?.fieldErrors;

		if (!errors) {
			return;
		}

		return Object.fromEntries(
			Object.entries(errors).filter(([field]) => {
				const submitted = submittedValues[field];

				return submitted === undefined || submitted === currentValues[field];
			})
		);
	});

	$effect(() => {
		const semester = selectedSemester;
		const state = selectedState;
		untrack(() => {
			if (semester !== "" && !validSemester) {
				selectedSemester = "";
			}

			if (state !== "" && !stateOptions.some((option) => option.value === state)) {
				selectedState = "";
			}
		});
	});
</script>

<svelte:head>
	<title>New term · Catalyst</title>
</svelte:head>

<div class="flex w-full max-w-3xl flex-col gap-6">
	<PageHeader title="New term" description="Create a school term with its start and end dates.">
		<Button href="/admin/terms" variant="outline" class="min-h-11">
			<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
			All terms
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

	<section class="max-w-2xl rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6" aria-labelledby="new-term-title">
		<h2 id="new-term-title" class="text-base font-semibold">Term details</h2>

		<form
			novalidate
			method="POST"
			use:enhance={() => {
				busy = true;
				submittedValues = { ...currentValues };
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
			<Field>
				<FieldLabel for="startsAt">Start date</FieldLabel>
				<Input id="startsAt" name="startsAt" type="date" required bind:value={startsAt} class="tabular-nums" />
				{#if fieldErrors?.["startsAt"]}
					<FieldError>{fieldErrors["startsAt"]}</FieldError>
				{/if}
			</Field>

			<Field>
				<FieldLabel for="endsAt">End date</FieldLabel>
				<Input id="endsAt" name="endsAt" type="date" required bind:value={endsAt} class="tabular-nums" aria-describedby={dateErrorId} />
				{#if rangeTooShort}
					<FieldError id="endsAt-range-error">{termRangeTooShortMessage}</FieldError>
				{:else if overlapError}
					<FieldError id="endsAt-overlap-error">{termOverlapMessage}</FieldError>
				{:else if fieldErrors?.["endsAt"]}
					<FieldError>{fieldErrors["endsAt"]}</FieldError>
				{/if}
			</Field>

			<Field>
				<FieldLabel for="semester">Semester</FieldLabel>
				<Select.Root type="single" name="semester" required bind:value={selectedSemester} items={semesterOptions}>
					<Select.Trigger id="semester" aria-label="Semester">
						<Select.Value placeholder="Choose a semester" />
					</Select.Trigger>
					<Select.Content>
						{#each semesterOptions as option (option.value)}
							<Select.Item value={option.value}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				{#if fieldErrors?.["semester"]}
					<FieldError>{fieldErrors["semester"]}</FieldError>
				{/if}
			</Field>

			<Field>
				<FieldLabel for="state">State</FieldLabel>
				<Select.Root type="single" name="state" bind:value={selectedState} items={stateOptions}>
					<Select.Trigger id="state" aria-label="State">
						<Select.Value placeholder="Choose a state" />
					</Select.Trigger>
					<Select.Content>
						{#each stateOptions as option (option.value)}
							<Select.Item value={option.value}>{option.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				{#if fieldErrors?.["state"]}
					<FieldError>{fieldErrors["state"]}</FieldError>
				{/if}
				<FieldDescription>Defaults to Planned.</FieldDescription>
			</Field>

			<div class="rounded-xl border border-border bg-muted/40 px-4 py-3 sm:col-span-2" aria-live="polite">
				<p class="text-xs font-medium text-muted-foreground">Generated term name</p>
				{#if identity}
					<p class="mt-1 text-base font-semibold">{identity.name}</p>
					<p class="mt-0.5 text-sm text-muted-foreground tabular-nums">{identity.code}</p>
				{:else}
					<p class="mt-1 text-sm text-muted-foreground">
						{validSemester ? "Enter a start date to preview the term name" : "Choose a semester to preview the term name"}
					</p>
				{/if}
			</div>

			<div class="border-t border-border pt-4 sm:col-span-2">
				<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy || rangeTooShort} aria-busy={busy} aria-describedby={dateErrorId}>
					<HugeiconsIcon icon={Add01Icon} data-icon="inline-start" aria-hidden="true" />
					{busy ? "Creating term…" : "Create term"}
				</Button>
			</div>
		</form>
	</section>
</div>
