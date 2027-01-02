<script lang="ts">
	import { enhance } from "$app/forms";
	import PageHeader from "#lib/components/shared/page-header.svelte";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#lib/components/ui/card/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { FieldError } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
	const loaded = $derived(await data.deferred);

	let busyKey = $state("");
	let previous = $state<{ ceiling: string | null; key: string; pef: string | null } | null>(null);

	const keyOf = (programId: string, termId: string) => `${programId}::${termId}`;

	const savedDiff = $derived.by(() => {
		if (form?.saved === undefined || previous === null) {
			return [];
		}

		const lines: string[] = [];
		const afterPef = String(form.setting.pefThresholdHours);

		const afterCeiling =
			form.setting.creditCeilingHours === null
				? null
				: String(form.setting.creditCeilingHours);

		if (previous.pef !== afterPef) {
			lines.push(
				`PEF eligibility hours: ${previous.pef ?? "not set"} to ${afterPef}`
			);
		}

		if (previous.ceiling !== afterCeiling) {
			lines.push(
				`Credit ceiling hours: ${previous.ceiling ?? "not set"} to ${afterCeiling ?? "not set"}`
			);
		}

		return lines;
	});
</script>

<svelte:head>
	<title>Cohort limits · OJT Adviser · Catalyst</title>
</svelte:head>

<div class="flex flex-col gap-6">
	<PageHeader
		title="Cohort limits"
		description="Set PEF eligibility hours, the applicable credit ceiling and the justification for a pre-lock override. Locked cohorts cannot be changed."
	/>

	{#if loaded.notice}
		<div role="alert" class="border-destructive/40 bg-destructive-surface text-destructive rounded-md border p-4 text-sm">
			{loaded.notice}
		</div>
	{/if}

	{#if form?.error}
		<div role="alert" class="border-destructive/40 bg-destructive-surface text-destructive rounded-md border p-4 text-sm">
			{form.error}
		</div>
	{/if}

	{#if form?.saved}
		<div role="status" class="border-success/40 bg-success-surface text-success rounded-md border p-4 text-sm">
			<p class="font-medium">
				{form.setting.programCode} · {form.setting.termCode} limits saved.
			</p>
			<p>Required hours: {form.setting.requiredHours}. PEF eligibility hours: {form.setting.pefThresholdHours}. Credit ceiling hours: {form.setting.creditCeilingHours ?? "not set"}.</p>
			{#if savedDiff.length > 0}
				<ul class="mt-2 list-disc pl-4">
					{#each savedDiff as line (line)}
						<li>{line}</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}

	{#if loaded.cohorts.length === 0}
		<Card>
			<CardContent class="py-8 text-center text-sm text-muted-foreground">
				No active program and term assignment yet. Your cohort limits appear once the Admin assigns you.
			</CardContent>
		</Card>
	{:else}
		{#each loaded.cohorts as cohort (keyOf(cohort.programId, cohort.termId))}
			{@const recordKey = keyOf(cohort.programId, cohort.termId)}
			<Card>
				<CardHeader>
					<CardTitle>{cohort.programCode} · {cohort.termCode}</CardTitle>
					<CardDescription>
						{#if cohort.locked}
							Locked cohort · required {cohort.requiredHours ?? "not set"} hours, PEF {cohort.pefThresholdHours ?? "not set"} hours, ceiling {cohort.creditCeilingHours ?? "not set"} hours.
						{:else}
							Required hours are set by the Admin ({cohort.requiredHours ?? "not set"} hours).
						{/if}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form
						method="POST"
						action="?/saveLimits"
						use:enhance={({ formElement }) => {
							const pef = formElement.elements.namedItem("pefThresholdHours");
							const ceiling = formElement.elements.namedItem("creditCeilingHours");
							previous = {
								ceiling: ceiling instanceof HTMLInputElement && ceiling.value !== "" ? ceiling.value : null,
								key: recordKey,
								pef: pef instanceof HTMLInputElement ? pef.value : null,
							};
							busyKey = recordKey;

							return async ({ update }) => {
								busyKey = "";
								await update();
							};
						}}
						class="space-y-4"
					>
						<input type="hidden" name="programId" value={cohort.programId} />
						<input type="hidden" name="termId" value={cohort.termId} />
						<div class="grid gap-4 sm:grid-cols-2">
							<FormField id="pef-{recordKey}" label="PEF eligibility hours">
								{#snippet children({ ariaInvalid, describedBy, id })}
									<Input
										{id}
										name="pefThresholdHours"
										type="number"
										min="1"
										value={cohort.pefThresholdHours ?? ""}
										disabled={cohort.locked || busyKey === recordKey}
										required
										aria-invalid={ariaInvalid}
										aria-describedby={describedBy}
									/>
								{/snippet}
							</FormField>
							<FormField id="ceiling-{recordKey}" label="Credit ceiling hours" optional>
								{#snippet children({ ariaInvalid, describedBy, id })}
									<Input
										{id}
										name="creditCeilingHours"
										type="number"
										min="1"
										value={cohort.creditCeilingHours ?? ""}
										disabled={cohort.locked || busyKey === recordKey}
										aria-invalid={ariaInvalid}
										aria-describedby={describedBy}
									/>
								{/snippet}
							</FormField>
						</div>
						<FormField
							error={form?.fieldErrors?.["overrideJustification"]}
							id="reason-{recordKey}"
							label="Override justification"
							optional
						>
							{#snippet children({ ariaInvalid, describedBy, id })}
								<Input
									{id}
									name="overrideJustification"
									value={cohort.overrideJustification}
									disabled={cohort.locked || busyKey === recordKey}
									aria-invalid={ariaInvalid}
									aria-describedby={describedBy}
								/>
							{/snippet}
						</FormField>
						{#if form?.fieldErrors?.["pefThresholdHours"] || form?.fieldErrors?.["creditCeilingHours"] || form?.fieldErrors?.["requiredHours"]}
							<FieldError>
								{form.fieldErrors["pefThresholdHours"] ?? form.fieldErrors["creditCeilingHours"] ?? form.fieldErrors["requiredHours"]}
							</FieldError>
						{/if}
						<Button type="submit" disabled={cohort.locked || busyKey === recordKey} aria-busy={busyKey === recordKey}>
							{busyKey === recordKey ? "Saving limits..." : "Save limits"}
						</Button>
					</form>
				</CardContent>
			</Card>
		{/each}
	{/if}
</div>
