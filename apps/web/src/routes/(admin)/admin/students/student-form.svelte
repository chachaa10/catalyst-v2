<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { numericDigits } from "#lib/input-format.ts";
	import { settle } from "#lib/settle.ts";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	import type {
		StudentFormValues,
		StudentProgramOption,
		StudentSectionCourseOption,
	} from "#lib/features/users/student-form-presentation.ts";

	interface Props {
		correctionFields?: boolean | undefined;
		fieldErrors?: Record<string, string> | undefined;
		error?: string | undefined;
		programs: StudentProgramOption[];
		reason?: string | undefined;
		sectionCourses: StudentSectionCourseOption[];
		graduationDate?: string | null | undefined;
		source?: string | undefined;
		status?: string | undefined;
		submitLabel: string;
		values: StudentFormValues;
	}

	let {
		correctionFields = false,
		fieldErrors,
		graduationDate,
		error,
		programs,
		reason,
		sectionCourses,
		source,
		status = "enrolled",
		submitLabel,
		values,
	}: Props = $props();

	let busy = $state(false);
	let studentId = $state(untrack(() => numericDigits(values.studentId, 8)));
	let selectedProgramId = $state(untrack(() => values.programId));
	let selectedYearLevel = $state(untrack(() => values.yearLevel));
	let selectedSectionCourseId = $state(untrack(() => values.sectionCourseId));
	let selectedStatus = $state(untrack(() => status));

	const statusItems = [
		{ value: "enrolled", label: "Enrolled" },
		{ value: "inactive", label: "Inactive" },
		{ value: "graduated", label: "Graduated" },
		{ value: "withdrawn", label: "Withdrawn" },
	];

	const yearItems = [
		{ value: "3", label: "Year 3" },
		{ value: "4", label: "Year 4" },
	];

	const visiblePrograms = $derived(
		selectedYearLevel
			? programs.filter((program) => String(program.ojtStartYear) === selectedYearLevel)
			: programs,
	);

	const visibleSectionCourses = $derived(
		selectedProgramId
			? sectionCourses.filter(
					(section) =>
						section.programId === selectedProgramId &&
						(!selectedYearLevel || String(section.yearLevel) === selectedYearLevel),
				)
			: [],
	);

	const handleYearLevelChange = (yearLevel: string) => {
		selectedYearLevel = yearLevel;

		const program = programs.find((item) => item.value === selectedProgramId);

		if (program && String(program.ojtStartYear) !== yearLevel) {
			selectedProgramId = "";
		}

		const section = sectionCourses.find((item) => item.value === selectedSectionCourseId);

		if (section && (section.programId !== selectedProgramId || String(section.yearLevel) !== yearLevel)) {
			selectedSectionCourseId = "";
		}
	};

	const handleProgramChange = (programId: string) => {
		selectedProgramId = programId;

		const section = sectionCourses.find((item) => item.value === selectedSectionCourseId);

		if (section && section.programId !== programId) {
			selectedSectionCourseId = "";
		}
	};
</script>

{#if error}
	<p
		class="flex items-start gap-2.5 rounded-xl border border-state-danger-ink/40 bg-state-danger-soft px-4 py-3 text-sm font-medium text-state-danger-ink"
		role="alert"
	>
		<HugeiconsIcon icon={AlertCircleIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>{error}</span>
	</p>
{/if}

<form
	novalidate
	method="POST"
	class="flex flex-col gap-5"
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
>
	<fieldset>
		<legend class="text-base font-semibold">Personal details</legend>
		<div class="mt-4 grid gap-4 sm:grid-cols-2">
			<FormField error={fieldErrors?.["studentId"]} id="studentId" label="Student ID">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="studentId"
						value={studentId}
						oninput={(event) => {
							const next = numericDigits(event.currentTarget.value, 8);
							event.currentTarget.value = next;
							studentId = next;
						}}
						required
						placeholder="00000000"
						inputmode="numeric"
						pattern="[0-9]*"
						maxlength={8}
						autocomplete="off"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>

			<FormField error={fieldErrors?.["firstName"]} id="firstName" label="First name">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="firstName"
						value={values.firstName}
						required
						autocomplete="off"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>

			<FormField
				error={fieldErrors?.["middleName"]}
				id="middleName"
				label="Middle name"
				optional
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="middleName"
						value={values.middleName}
						autocomplete="off"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>

			<FormField error={fieldErrors?.["surname"]} id="surname" label="Surname">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="surname"
						value={values.surname}
						required
						autocomplete="off"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>

			<FormField
				error={fieldErrors?.["extensionName"]}
				id="extensionName"
				label="Extension name"
				optional
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="extensionName"
						value={values.extensionName}
						placeholder="Jr., Sr., III"
						autocomplete="off"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>

			<FormField error={fieldErrors?.["email"]} id="email" label="Email">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Input
						{id}
						name="email"
						type="email"
						value={values.email}
						required
						autocomplete="off"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>
		</div>
	</fieldset>

	{#if correctionFields}
		<Separator class="border-border" />

		<fieldset>
			<legend class="text-base font-semibold">Correction record</legend>
			<div class="mt-4 grid gap-4">
				<FormField
					error={fieldErrors?.["source"]}
					hint="Name the school record used to check the correction."
					id="source"
					label="Source"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="source"
							value={source ?? ""}
							required
							maxlength={200}
							autocomplete="off"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>

				<FormField
					error={fieldErrors?.["reason"]}
					hint="Explain the school entry error and the correction."
					id="reason"
					label="Reason"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Textarea
							{id}
							name="reason"
							value={reason ?? ""}
							rows={2}
							required
							maxlength={1000}
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
			</div>
		</fieldset>
	{/if}

	<Separator class="border-border" />

	<fieldset>
		<legend class="text-base font-semibold">Academic details</legend>
		<div class="mt-4 grid gap-4 sm:grid-cols-2">
			<FormField error={fieldErrors?.["yearLevel"]} id="yearLevel" label="Year level">
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root
						type="single"
						name="yearLevel"
						bind:value={selectedYearLevel}
						onValueChange={handleYearLevelChange}
						items={yearItems}
					>
						<Select.Trigger
							{id}
							aria-label="Year level"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value placeholder="Choose a year level" />
						</Select.Trigger>
						<Select.Content>
							{#each yearItems as year (year.value)}
								<Select.Item value={year.value}>{year.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<FormField
				error={fieldErrors?.["programId"]}
				hint={selectedYearLevel ? undefined : "Choose a year level first."}
				id="programId"
				label="Program"
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root
						type="single"
						name="programId"
						bind:value={selectedProgramId}
						onValueChange={handleProgramChange}
						disabled={!selectedYearLevel}
						items={visiblePrograms}
					>
						<Select.Trigger
							{id}
							aria-label="Program"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value
								placeholder={selectedYearLevel ? "Choose a program" : "Choose a year level first"}
							/>
						</Select.Trigger>
						<Select.Content>
							{#each visiblePrograms as program (program.value)}
								<Select.Item value={program.value}>{program.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<FormField
				class="sm:col-span-2"
				error={fieldErrors?.["sectionCourseId"]}
				hint={selectedProgramId ? undefined : "Choose a program first."}
				id="sectionCourseId"
				label="Section course"
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root
						type="single"
						name="sectionCourseId"
						bind:value={selectedSectionCourseId}
						disabled={!selectedProgramId}
						items={visibleSectionCourses}
					>
						<Select.Trigger
							{id}
							aria-label="Section course"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value
								placeholder={selectedProgramId ? "Choose a section course" : "Choose a program first"}
							/>
						</Select.Trigger>
						<Select.Content>
							{#each visibleSectionCourses as section (section.value)}
								<Select.Item value={section.value}>{section.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>

			<FormField
				class="sm:col-span-2"
				error={fieldErrors?.["status"]}
				id="status"
				label="Enrollment status"
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Select.Root type="single" name="status" bind:value={selectedStatus} items={statusItems}>
						<Select.Trigger
							{id}
							aria-label="Enrollment status"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						>
							<Select.Value placeholder="Choose an enrollment status" />
						</Select.Trigger>
						<Select.Content>
							{#each statusItems as item (item.value)}
								<Select.Item value={item.value}>{item.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				{/snippet}
			</FormField>
			{#if selectedStatus === "graduated"}
				<FormField
					class="sm:col-span-2"
					error={fieldErrors?.["graduationDate"]}
					hint="Use the date on the official graduation record."
					id="graduationDate"
					label="Official graduation date"
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							name="graduationDate"
							type="date"
							required
							value={graduationDate ?? ""}
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
			{/if}
		</div>
	</fieldset>

	<div class="border-t border-border pt-4">
		<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
			<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
			{busy ? "Saving…" : submitLabel}
		</Button>
	</div>
</form>
