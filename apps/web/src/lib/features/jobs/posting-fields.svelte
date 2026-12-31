<script lang="ts">
	import FormField from "#lib/components/shared/form-field.svelte";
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
	<FormField class="sm:col-span-2" id="posting-title" label="Position title">
		{#snippet children({ ariaInvalid, describedBy, id })}
			<Input
				{id}
				name="title"
				required
				minlength={3}
				maxlength={140}
				value={values.title}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			/>
		{/snippet}
	</FormField>

	<FormField id="posting-program" label="Program">
		{#snippet children({ ariaInvalid, describedBy, id })}
			<NativeSelect.Root
				{id}
				name="programId"
				required
				class="w-full"
				value={values.programId}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			>
				{#each programs as program (program.id)}
					<NativeSelect.Option value={program.id}>
						{program.code} — {program.name}
					</NativeSelect.Option>
				{/each}
			</NativeSelect.Root>
		{/snippet}
	</FormField>

	<FormField id="posting-location" label="Work location">
		{#snippet children({ ariaInvalid, describedBy, id })}
			<Input
				{id}
				name="location"
				required
				maxlength={160}
				value={values.location}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			/>
		{/snippet}
	</FormField>

	<FormField id="posting-slots" label="Slots">
		{#snippet children({ ariaInvalid, describedBy, id })}
			<Input
				{id}
				name="slots"
				type="number"
				required
				min={1}
				max={500}
				value={values.slots}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			/>
		{/snippet}
	</FormField>

	<FormField id="posting-work-mode" label="Work arrangement">
		{#snippet children({ ariaInvalid, describedBy, id })}
			<NativeSelect.Root
				{id}
				name="workMode"
				required
				class="w-full"
				value={values.workMode}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			>
				<NativeSelect.Option value="onsite">Onsite</NativeSelect.Option>
			</NativeSelect.Root>
		{/snippet}
	</FormField>

	<FormField id="posting-deadline" label="Application deadline">
		{#snippet children({ ariaInvalid, describedBy, id })}
			<Input
				{id}
				name="applicationDeadline"
				type="date"
				required
				value={values.applicationDeadline}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			/>
		{/snippet}
	</FormField>

	<FormField id="posting-starts" label="Start date">
		{#snippet children({ ariaInvalid, describedBy, id })}
			<Input
				{id}
				name="startsAt"
				type="date"
				required
				value={values.startsAt}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			/>
		{/snippet}
	</FormField>

	<FormField id="posting-ends" label="End date">
		{#snippet children({ ariaInvalid, describedBy, id })}
			<Input
				{id}
				name="endsAt"
				type="date"
				required
				value={values.endsAt}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			/>
		{/snippet}
	</FormField>

	<FormField
		class="sm:col-span-2"
		hint="Describe the internship role, duties and expectations."
		id="posting-description"
		label="Description"
	>
		{#snippet children({ ariaInvalid, describedBy, id })}
			<Textarea
				{id}
				name="description"
				required
				minlength={20}
				maxlength={4000}
				rows={4}
				value={values.description}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			/>
		{/snippet}
	</FormField>

	<FormField
		class="sm:col-span-2"
		id="posting-conditions"
		label="Conditions"
		optional
	>
		{#snippet children({ ariaInvalid, describedBy, id })}
			<Textarea
				{id}
				name="conditions"
				maxlength={2000}
				rows={2}
				value={values.conditions}
				aria-invalid={ariaInvalid}
				aria-describedby={describedBy}
			/>
		{/snippet}
	</FormField>
</div>
