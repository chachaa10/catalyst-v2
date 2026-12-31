<script lang="ts">
	import {
		Field,
		FieldDescription,
		FieldLabel,
	} from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as NativeSelect from "#lib/components/ui/native-select/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	interface ProgramOption {
		code: string;
		id: string;
		name: string;
	}

	interface FormValues {
		applicationDeadline: string;
		conditions: string;
		description: string;
		endsAt: string;
		location: string;
		programId: string;
		slots: string;
		startsAt: string;
		title: string;
		workMode: string;
	}

	interface Props {
		programs: readonly ProgramOption[];
		values: FormValues;
	}

	let { programs, values }: Props = $props();
</script>

<div class="grid gap-4 sm:grid-cols-2">
	<Field class="sm:col-span-2">
		<FieldLabel for="posting-title">Position title</FieldLabel>
		<Input
			id="posting-title"
			name="title"
			required
			minlength={3}
			maxlength={140}
			value={values.title}
		/>
	</Field>

	<Field>
		<FieldLabel for="posting-program">Program</FieldLabel>
		<NativeSelect.Root
			id="posting-program"
			name="programId"
			required
			class="w-full"
			value={values.programId}
		>
			{#each programs as program (program.id)}
				<NativeSelect.Option value={program.id}>
					{program.code} — {program.name}
				</NativeSelect.Option>
			{/each}
		</NativeSelect.Root>
	</Field>

	<Field>
		<FieldLabel for="posting-location">Work location</FieldLabel>
		<Input
			id="posting-location"
			name="location"
			required
			maxlength={160}
			value={values.location}
		/>
	</Field>

	<Field>
		<FieldLabel for="posting-slots">Slots</FieldLabel>
		<Input
			id="posting-slots"
			name="slots"
			type="number"
			required
			min={1}
			max={500}
			value={values.slots}
		/>
	</Field>

	<Field>
		<FieldLabel for="posting-work-mode">Work arrangement</FieldLabel>
		<NativeSelect.Root
			id="posting-work-mode"
			name="workMode"
			required
			class="w-full"
			value={values.workMode}
		>
			<NativeSelect.Option value="onsite">Onsite</NativeSelect.Option>
		</NativeSelect.Root>
	</Field>

	<Field>
		<FieldLabel for="posting-deadline">Application deadline</FieldLabel>
		<Input
			id="posting-deadline"
			name="applicationDeadline"
			type="date"
			required
			value={values.applicationDeadline}
		/>
	</Field>

	<Field>
		<FieldLabel for="posting-starts">Start date</FieldLabel>
		<Input
			id="posting-starts"
			name="startsAt"
			type="date"
			required
			value={values.startsAt}
		/>
	</Field>

	<Field>
		<FieldLabel for="posting-ends">End date</FieldLabel>
		<Input
			id="posting-ends"
			name="endsAt"
			type="date"
			required
			value={values.endsAt}
		/>
	</Field>

	<Field class="sm:col-span-2">
		<FieldLabel for="posting-description">Description</FieldLabel>
		<Textarea
			id="posting-description"
			name="description"
			required
			minlength={20}
			maxlength={4000}
			rows={4}
			value={values.description}
		/>
		<FieldDescription>
			Describe the internship role, duties and expectations.
		</FieldDescription>
	</Field>

	<Field class="sm:col-span-2">
		<FieldLabel for="posting-conditions">Conditions (optional)</FieldLabel>
		<Textarea
			id="posting-conditions"
			name="conditions"
			maxlength={2000}
			rows={2}
			value={values.conditions}
		/>
	</Field>
</div>
