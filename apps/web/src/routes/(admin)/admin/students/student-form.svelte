<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Field, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";
	import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/svelte/select";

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
	<Field name="studentId">
		<FieldLabel>Student ID</FieldLabel>
		<Input name="studentId" value={values.studentId} required placeholder="00000000" autocomplete="off" />
	</Field>

	<div class="grid gap-4 sm:grid-cols-2">
		<Field name="firstName">
			<FieldLabel>First name</FieldLabel>
			<Input name="firstName" value={values.firstName} required autocomplete="off" />
		</Field>

		<Field name="middleName">
			<FieldLabel>Middle name</FieldLabel>
			<Input name="middleName" value={values.middleName} autocomplete="off" />
		</Field>

		<Field name="surname">
			<FieldLabel>Surname</FieldLabel>
			<Input name="surname" value={values.surname} required autocomplete="off" />
		</Field>

		<Field name="extensionName">
			<FieldLabel>Extension name</FieldLabel>
			<Input name="extensionName" value={values.extensionName} placeholder="Jr., Sr., III" autocomplete="off" />
		</Field>
	</div>

	<Field name="email">
		<FieldLabel>Email</FieldLabel>
		<Input name="email" type="email" value={values.email} required autocomplete="off" />
	</Field>

	<div class="grid gap-4 sm:grid-cols-2">
		<Field name="programId">
			<FieldLabel>Program</FieldLabel>
			<Select name="programId" items={programs} defaultValue={values.programId}>
				<SelectTrigger aria-label="Program">
					<SelectValue placeholder="Choose a program" />
				</SelectTrigger>
				<SelectContent>
					{#each programs as program (program.value)}
						<SelectItem value={program.value}>{program.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
		</Field>

		<Field name="yearLevel">
			<FieldLabel>Year level</FieldLabel>
			<Select name="yearLevel" items={yearItems} defaultValue={values.yearLevel}>
				<SelectTrigger aria-label="Year level">
					<SelectValue placeholder="Choose a year level" />
				</SelectTrigger>
				<SelectContent>
					{#each yearItems as year (year.value)}
						<SelectItem value={year.value}>{year.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
		</Field>
	</div>

	<Field name="sectionCourseId">
		<FieldLabel>Section course</FieldLabel>
		<Select name="sectionCourseId" items={sectionCourses} defaultValue={values.sectionCourseId}>
			<SelectTrigger aria-label="Section course">
				<SelectValue placeholder="Choose a section course" />
			</SelectTrigger>
			<SelectContent>
				{#each sectionCourses as section (section.value)}
					<SelectItem value={section.value}>{section.label}</SelectItem>
				{/each}
			</SelectContent>
		</Select>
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
