<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import PlusIcon from "@hugeicons/core-free-icons/PlusIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { formatStudentDate } from "#lib/features/student/format.ts";

	import type {
		LedgerActionData,
		LedgerDepartmentPeriodView,
		LedgerView
	} from "./types.ts";

	interface Props {
		form: LedgerActionData | undefined;
		placementSlug: string;
		view: LedgerView;
	}

	let { form, view }: Props = $props();

	interface DepartmentPeriodRow {
		department: string;
		endedOn: string;
		key: string;
		notes: string;
		startedOn: string;
	}

	const keySource = { next: 0 };

	const nextRowKey = () => {
		keySource.next += 1;

		return `period-${keySource.next}`;
	};

	const rowsForView = (periods: readonly LedgerDepartmentPeriodView[]) =>
		periods.map((period) => ({
			department: period.department,
			endedOn: period.endedOn ?? "",
			key: nextRowKey(),
			notes: period.notes ?? "",
			startedOn: period.startedOn
		})) satisfies DepartmentPeriodRow[];

	const ledgerSignature = (value: LedgerView) =>
		JSON.stringify({
			departmentPeriods: value.departmentPeriods.map((period) => [
				period.key,
				period.department,
				period.startedOn,
				period.endedOn ?? "",
				period.notes ?? ""
			]),
			privateDetails: value.privateDetails ?? ""
		});

	let privateDetails = $state(untrack(() => view.privateDetails ?? ""));

	let rows = $state<DepartmentPeriodRow[]>(
		untrack(() => rowsForView(view.departmentPeriods))
	);

	let busy = $state(false);

	let lastSignature = $state(untrack(() => ledgerSignature(view)));
	const currentSignature = $derived(ledgerSignature(view));

	$effect(() => {
		if (currentSignature !== lastSignature) {
			lastSignature = currentSignature;
			privateDetails = view.privateDetails ?? "";
			rows = rowsForView(view.departmentPeriods);
		}
	});

	const fieldErrors: Record<string, string> = $derived(
		form?.intent === "save" ? (form.fieldErrors ?? {}) : {}
	);

	const saveError = $derived(form?.intent === "save" ? form.error : undefined);
	const saved = $derived(form?.saved);
	const privateDetailsError = $derived(fieldErrors["privateDetails"]);
	const facts = $derived(view.facts);

	const addRow = () => {
		if (rows.length >= 10) {
			return;
		}

		rows = [
			...rows,
			{
				department: "",
				endedOn: "",
				key: nextRowKey(),
				notes: "",
				startedOn: ""
			}
		];
	};

	const removeRow = (key: string) => {
		rows = rows.filter((row) => row.key !== key);
	};
</script>

<Alert.Root class="border-state-info-ink/25 bg-state-info-soft text-state-info-ink">
	<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
	<Alert.Title>No official credit is added</Alert.Title>
	<Alert.Description class="text-foreground/80">
		The Apprentice Ledger is a supporting practice record only. It does not add credited
		minutes or replace time records, weekly reports, clearance or the OJT records summary.
		The Ledger adds no official credit.
	</Alert.Description>
</Alert.Root>

<section
	class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="ledger-facts-heading"
>
	<div>
		<h2 id="ledger-facts-heading" class="text-lg font-semibold">
			Prefilled student and placement facts
		</h2>
		<p class="mt-0.5 text-sm text-muted-foreground">
			These read-only facts come from your student record and placement.
		</p>
	</div>
	<dl class="grid gap-4 sm:grid-cols-2">
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Student
			</dt>
			<dd class="mt-1 text-sm break-words">{facts.studentName}</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Student ID
			</dt>
			<dd class="mt-1 text-sm break-words">
				{facts.studentNumber ?? "Not recorded"}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Program
			</dt>
			<dd class="mt-1 text-sm break-words">
				{facts.programName} ({facts.programCode})
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Section
			</dt>
			<dd class="mt-1 text-sm break-words">
				{facts.sectionName ?? "Not recorded"}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Company
			</dt>
			<dd class="mt-1 text-sm break-words">{facts.companyName}</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Position
			</dt>
			<dd class="mt-1 text-sm break-words">{facts.positionTitle}</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Supervisor
			</dt>
			<dd class="mt-1 text-sm break-words">
				{facts.supervisorName ?? "Not recorded"}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				OJT adviser
			</dt>
			<dd class="mt-1 text-sm break-words">
				{facts.adviserName ?? "Not recorded"}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Official start date
			</dt>
			<dd class="mt-1 text-sm break-words">
				{formatStudentDate(facts.officialStartDate)}
			</dd>
		</div>
		<div class="min-w-0">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Semester end reference
			</dt>
			<dd class="mt-1 text-sm break-words">
				{formatStudentDate(facts.semesterEndDate)}
			</dd>
		</div>
		<div class="min-w-0 sm:col-span-2">
			<dt class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
				Schedule
			</dt>
			<dd class="mt-1 text-sm break-words">
				{facts.schedule ?? "Not recorded"}
			</dd>
		</div>
	</dl>
</section>

<section
	class="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
	aria-labelledby="ledger-details-heading"
>
	<div>
		<h2 id="ledger-details-heading" class="text-lg font-semibold">
			Private details and department periods
		</h2>
		<p class="mt-0.5 text-sm text-muted-foreground">
			These details stay on your Ledger only. They do not change official records or add
			credit.
		</p>
	</div>

	{#if saved}
		<Alert.Root
			role="status"
			class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
		>
			<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
			<Alert.Title>{saved.title}</Alert.Title>
			<Alert.Description class="text-foreground/80">
				<p>{saved.text}</p>
				{#if saved.changes.length > 0}
					<ul class="list-disc ps-4">
						{#each saved.changes as change (change)}
							<li>{change}</li>
						{/each}
					</ul>
				{/if}
			</Alert.Description>
		</Alert.Root>
	{/if}

	{#if saveError}
		<Alert.Root variant="destructive">
			<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
			<Alert.Title>We could not save the Ledger details</Alert.Title>
			<Alert.Description>{saveError}</Alert.Description>
		</Alert.Root>
	{/if}

	<form
		method="POST"
		action="?/save"
		novalidate
		class="flex flex-col gap-4"
		use:enhance={() => {
			busy = true;

			return async ({ update }) => {
				try {
					await update({ reset: false });
				} finally {
					busy = false;
				}
			};
		}}
	>
		<Field.Field data-invalid={privateDetailsError !== undefined}>
			<Field.FieldLabel for="ledger-private-details">
				Private details (optional)
			</Field.FieldLabel>
			<Textarea
				id="ledger-private-details"
				name="privateDetails"
				rows={4}
				maxlength={2000}
				bind:value={privateDetails}
				aria-invalid={privateDetailsError !== undefined}
				aria-describedby={privateDetailsError !== undefined
					? "ledger-private-details-help ledger-private-details-error"
					: "ledger-private-details-help"}
			/>
			<Field.FieldDescription id="ledger-private-details-help">
				Optional private notes. Up to 2000 characters.
			</Field.FieldDescription>
			{#if privateDetailsError}
				<Field.FieldError id="ledger-private-details-error">
					{privateDetailsError}
				</Field.FieldError>
			{/if}
		</Field.Field>

		<div class="flex flex-col gap-3">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h3 class="text-base font-semibold">Department periods</h3>
					<p class="text-xs text-muted-foreground">
						Department periods are optional. Add a dated rotation if your placement uses
						departments.
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					class="min-h-11"
					disabled={rows.length >= 10}
					onclick={addRow}
				>
					<HugeiconsIcon icon={PlusIcon} data-icon="inline-start" aria-hidden="true" />
					Add department period
				</Button>
			</div>

			{#if rows.length === 0}
				<p
					class="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground"
				>
					No department periods recorded yet. Add a dated rotation if your placement uses
					departments.
				</p>
			{/if}

			{#each rows as row, index (row.key)}
				{@const departmentError = fieldErrors[`department_${index}`]}
				{@const startedOnError = fieldErrors[`startedOn_${index}`]}
				{@const endedOnError = fieldErrors[`endedOn_${index}`]}
				{@const notesError = fieldErrors[`notes_${index}`]}
				<fieldset class="flex flex-col gap-3 rounded-lg border border-border p-3 sm:p-4">
					<legend class="px-1 text-sm font-semibold">
						Department period {index + 1}
					</legend>

					<Field.Field data-invalid={departmentError !== undefined}>
						<Field.FieldLabel for={`ledger-department-${row.key}`}>
							Department
						</Field.FieldLabel>
						<Input
							id={`ledger-department-${row.key}`}
							name="department"
							required
							maxlength={120}
							class="min-h-11"
							bind:value={row.department}
							aria-invalid={departmentError !== undefined}
							aria-describedby={departmentError !== undefined
								? `ledger-department-${row.key}-error`
								: undefined}
						/>
						{#if departmentError}
							<Field.FieldError id={`ledger-department-${row.key}-error`}>
								{departmentError}
							</Field.FieldError>
						{/if}
					</Field.Field>

					<div class="grid gap-3 sm:grid-cols-2">
						<Field.Field data-invalid={startedOnError !== undefined}>
							<Field.FieldLabel for={`ledger-started-on-${row.key}`}>
								Start date
							</Field.FieldLabel>
							<Input
								id={`ledger-started-on-${row.key}`}
								name="startedOn"
								type="date"
								required
								class="min-h-11"
								bind:value={row.startedOn}
								aria-invalid={startedOnError !== undefined}
								aria-describedby={startedOnError !== undefined
									? `ledger-started-on-${row.key}-error`
									: undefined}
							/>
							{#if startedOnError}
								<Field.FieldError id={`ledger-started-on-${row.key}-error`}>
									{startedOnError}
								</Field.FieldError>
							{/if}
						</Field.Field>

						<Field.Field data-invalid={endedOnError !== undefined}>
							<Field.FieldLabel for={`ledger-ended-on-${row.key}`}>
								End date (optional)
							</Field.FieldLabel>
							<Input
								id={`ledger-ended-on-${row.key}`}
								name="endedOn"
								type="date"
								class="min-h-11"
								bind:value={row.endedOn}
								aria-invalid={endedOnError !== undefined}
								aria-describedby={endedOnError !== undefined
									? `ledger-ended-on-${row.key}-error`
									: undefined}
							/>
							{#if endedOnError}
								<Field.FieldError id={`ledger-ended-on-${row.key}-error`}>
									{endedOnError}
								</Field.FieldError>
							{/if}
						</Field.Field>
					</div>

					<Field.Field data-invalid={notesError !== undefined}>
						<Field.FieldLabel for={`ledger-notes-${row.key}`}>
							Notes (optional)
						</Field.FieldLabel>
						<Input
							id={`ledger-notes-${row.key}`}
							name="notes"
							maxlength={500}
							class="min-h-11"
							bind:value={row.notes}
							aria-invalid={notesError !== undefined}
							aria-describedby={notesError !== undefined
								? `ledger-notes-${row.key}-error`
								: undefined}
						/>
						{#if notesError}
							<Field.FieldError id={`ledger-notes-${row.key}-error`}>
								{notesError}
							</Field.FieldError>
						{/if}
					</Field.Field>

					<div class="flex justify-end">
						<Button
							type="button"
							variant="outline"
							class="min-h-11"
							aria-label={`Remove period ${index + 1}`}
							onclick={() => removeRow(row.key)}
						>
							<HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" aria-hidden="true" />
							Remove period
						</Button>
					</div>
				</fieldset>
			{/each}
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<Button type="submit" class="min-h-11" disabled={busy} aria-busy={busy}>
				{#if busy}
					<Spinner data-icon="inline-start" />
					Saving Ledger details…
				{:else}
					<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
					Save Ledger details
				{/if}
			</Button>
		</div>
	</form>
</section>
