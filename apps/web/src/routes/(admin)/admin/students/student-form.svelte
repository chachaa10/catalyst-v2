<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Field, FieldLabel } from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	interface OptionItem {
		value: string;
		label: string;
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
		programs: OptionItem[];
		sectionCourses: OptionItem[];
		submitLabel: string;
		values: StudentValues;
	}

	let { error, programs, sectionCourses, submitLabel, values }: Props = $props();

	let selectedProgramId = $state(values.programId);
	let selectedYearLevel = $state(values.yearLevel);
	let selectedSectionCourseId = $state(values.sectionCourseId);

	const yearItems = [
		{ value: "1", label: "Year 1" },
		{ value: "2", label: "Year 2" },
		{ value: "3", label: "Year 3" },
		{ value: "4", label: "Year 4" },
		{ value: "5", label: "Year 5" },
		{ value: "6", label: "Year 6" },
	];
</script>

{#if error}
	<p
		class="rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
		role="alert"
	>
		{error}
	</p>
{/if}

<form method="POST" class="flex flex-col gap-4" use:enhance>
	<Field>
		<FieldLabel for="studentId">Student ID</FieldLabel>
		<Input id="studentId" name="studentId" value={values.studentId} required placeholder="00000000" autocomplete="off" />
	</Field>

	<div class="grid gap-4 sm:grid-cols-2">
		<Field>
			<FieldLabel for="firstName">First name</FieldLabel>
			<Input id="firstName" name="firstName" value={values.firstName} required autocomplete="off" />
		</Field>

		<Field>
			<FieldLabel for="middleName">Middle name</FieldLabel>
			<Input id="middleName" name="middleName" value={values.middleName} autocomplete="off" />
		</Field>

		<Field>
			<FieldLabel for="surname">Surname</FieldLabel>
			<Input id="surname" name="surname" value={values.surname} required autocomplete="off" />
		</Field>

		<Field>
			<FieldLabel for="extensionName">Extension name</FieldLabel>
			<Input id="extensionName" name="extensionName" value={values.extensionName} placeholder="Jr., Sr., III" autocomplete="off" />
		</Field>
	</div>

	<Field>
		<FieldLabel for="email">Email</FieldLabel>
		<Input id="email" name="email" type="email" value={values.email} required autocomplete="off" />
	</Field>

	<div class="grid gap-4 sm:grid-cols-2">
		<Field>
			<FieldLabel for="programId">Program</FieldLabel>
			<Select.Root type="single" name="programId" bind:value={selectedProgramId}>
				<Select.Trigger id="programId" aria-label="Program">
					<Select.Value placeholder="Choose a program" />
				</Select.Trigger>
				<Select.Content>
					{#each programs as program (program.value)}
						<Select.Item value={program.value}>{program.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</Field>

		<Field>
			<FieldLabel for="yearLevel">Year level</FieldLabel>
			<Select.Root type="single" name="yearLevel" bind:value={selectedYearLevel}>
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
	</div>

	<Field>
		<FieldLabel for="sectionCourseId">Section course</FieldLabel>
		<Select.Root type="single" name="sectionCourseId" bind:value={selectedSectionCourseId}>
			<Select.Trigger id="sectionCourseId" aria-label="Section course">
				<Select.Value placeholder="Choose a section course" />
			</Select.Trigger>
			<Select.Content>
				{#each sectionCourses as section (section.value)}
					<Select.Item value={section.value}>{section.label}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
	</Field>

	<div>
		<Button
			type="submit"
			class="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
		>
			{submitLabel}
		</Button>
	</div>
</form>
