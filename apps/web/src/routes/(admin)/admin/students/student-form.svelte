<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldDescription, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { settle } from "#lib/settle.ts";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { untrack } from "svelte";

	interface OptionItem {
		value: string;
		label: string;
	}

	interface ProgramOptionItem extends OptionItem {
		ojtStartYear: number;
	}

	interface SectionCourseOptionItem extends OptionItem {
		programId: string;
		yearLevel: number;
	}

	interface StudentValues {
		studentId: string;
		firstName: string;
		middleName: string;
		surname: string;
		extensionName: string;
		email: string;
		programId: string;
		sectionCourseId: string;
		yearLevel: string;
	}

	interface Props {
		error?: string | undefined;
		programs: ProgramOptionItem[];
		sectionCourses: SectionCourseOptionItem[];
		status?: string | undefined;
		submitLabel: string;
		values: StudentValues;
	}

	let { error, programs, sectionCourses, status = "enrolled", submitLabel, values }: Props = $props();

	let busy = $state(false);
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

		if (
			section &&
			(section.programId !== selectedProgramId || String(section.yearLevel) !== yearLevel)
		) {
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
			<Field>
				<FieldLabel for="studentId">Student ID</FieldLabel>
				<Input id="studentId" name="studentId" value={values.studentId} required placeholder="00000000" autocomplete="off" />
			</Field>

			<Field>
				<FieldLabel for="firstName">First name</FieldLabel>
				<Input id="firstName" name="firstName" value={values.firstName} required autocomplete="off" />
			</Field>

			<Field>
				<FieldLabel for="middleName">Middle name (optional)</FieldLabel>
				<Input id="middleName" name="middleName" value={values.middleName} autocomplete="off" />
			</Field>

			<Field>
				<FieldLabel for="surname">Surname</FieldLabel>
				<Input id="surname" name="surname" value={values.surname} required autocomplete="off" />
			</Field>

			<Field>
				<FieldLabel for="extensionName">Extension name (optional)</FieldLabel>
				<Input id="extensionName" name="extensionName" value={values.extensionName} placeholder="Jr., Sr., III" autocomplete="off" />
			</Field>

			<Field>
				<FieldLabel for="email">Email</FieldLabel>
				<Input id="email" name="email" type="email" value={values.email} required autocomplete="off" />
			</Field>
		</div>
	</fieldset>

	<Separator class="border-border" />

	<fieldset>
		<legend class="text-base font-semibold">Academic details</legend>
		<div class="mt-4 grid gap-4 sm:grid-cols-2">
			<Field>
				<FieldLabel for="yearLevel">Year level</FieldLabel>
				<Select.Root
					type="single"
					name="yearLevel"
					bind:value={selectedYearLevel}
					onValueChange={handleYearLevelChange}
					items={yearItems}
				>
					<Select.Trigger id="yearLevel" aria-label="Year level">
						<Select.Value placeholder="Choose a year level" />
					</Select.Trigger>
					<Select.Content>
						{#each yearItems as year (year.value)}
							<Select.Item value={year.value}>{year.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</Field>

			<Field>
				<FieldLabel for="programId">Program</FieldLabel>
				<Select.Root
					type="single"
					name="programId"
					bind:value={selectedProgramId}
					onValueChange={handleProgramChange}
					disabled={!selectedYearLevel}
					items={visiblePrograms}
				>
					<Select.Trigger
						id="programId"
						aria-label="Program"
						aria-describedby={selectedYearLevel ? undefined : "programId-hint"}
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
				{#if !selectedYearLevel}
					<FieldDescription id="programId-hint">Choose a year level first.</FieldDescription>
				{/if}
			</Field>

			<Field class="sm:col-span-2">
				<FieldLabel for="sectionCourseId">Section course</FieldLabel>
				<Select.Root
					type="single"
					name="sectionCourseId"
					bind:value={selectedSectionCourseId}
					disabled={!selectedProgramId}
					items={visibleSectionCourses}
				>
					<Select.Trigger
						id="sectionCourseId"
						aria-label="Section course"
						aria-describedby={selectedProgramId ? undefined : "sectionCourseId-hint"}
					>
						<Select.Value
							placeholder={selectedProgramId
								? "Choose a section course"
								: "Choose a program first"}
						/>
					</Select.Trigger>
					<Select.Content>
						{#each visibleSectionCourses as section (section.value)}
							<Select.Item value={section.value}>{section.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
				{#if !selectedProgramId}
					<FieldDescription id="sectionCourseId-hint">Choose a program first.</FieldDescription>
				{/if}
			</Field>

			<Field class="sm:col-span-2">
				<FieldLabel for="status">Enrollment status</FieldLabel>
				<Select.Root
					type="single"
					name="status"
					bind:value={selectedStatus}
					items={statusItems}
				>
					<Select.Trigger id="status" aria-label="Enrollment status">
						<Select.Value placeholder="Choose an enrollment status" />
					</Select.Trigger>
					<Select.Content>
						{#each statusItems as item (item.value)}
							<Select.Item value={item.value}>{item.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</Field>
		</div>
	</fieldset>

	<div class="border-t border-border pt-4">
		<Button type="submit" class="min-h-11 w-full sm:w-auto" disabled={busy} aria-busy={busy}>
			<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
			{busy ? "Saving…" : submitLabel}
		</Button>
	</div>
</form>
