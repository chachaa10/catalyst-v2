<script lang="ts">
	import { untrack } from "svelte";

	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";

	import type { DiscoveryCriteria, DiscoveryFacets } from "@catalyst-v2/core/internships";

	import {
		allowanceOptions,
		closingOptions,
		eligibilityOptions,
		scheduleOptions,
		sortOptions
	} from "./view.ts";

	interface Props {
		criteria: DiscoveryCriteria;
		facets?: DiscoveryFacets | null;
		idPrefix: string;
		includeSort?: boolean;
	}

	let { criteria, facets = null, idPrefix, includeSort = false }: Props = $props();

	let program = $state(untrack(() => criteria.program));
	let industry = $state(untrack(() => criteria.industry));
	let allowance = $state(untrack(() => criteria.allowance));
	let schedule = $state(untrack(() => criteria.schedule));
	let closing = $state(untrack(() => criteria.closing));
	let eligibility = $state(untrack(() => criteria.eligibility));
	let sort = $state(untrack(() => criteria.sort));
	let startFrom = $state(untrack(() => criteria.startFrom));
	let startTo = $state(untrack(() => criteria.startTo));
	let selectedSkills = $state<string[]>(untrack(() => [...criteria.skills]));

	const optionsFor = (
		base: readonly { label: string; value: string }[],
		extra: string | null
	) => {
		if (extra === null || extra.length === 0) {
			return [...base];
		}

		const exists = base.some((option) => option.value === extra);

		return exists ? [...base] : [...base, { label: extra, value: extra }];
	};

	const programOptions = $derived(
		optionsFor(
			[
				{ label: "All programs", value: "all" },
				...(facets?.programs ?? []).map((programFacet) => ({
					label: programFacet.label,
					value: programFacet.slug
				}))
			],
			criteria.program === "all" ? null : criteria.program
		)
	);

	const industryOptions = $derived(
		optionsFor(
			[
				{ label: "All industries", value: "all" },
				...(facets?.industries ?? []).map((industryFacet) => ({
					label: industryFacet,
					value: industryFacet
				}))
			],
			criteria.industry === "all" ? null : criteria.industry
		)
	);

	const skillOptions = $derived(
		[
			...new Set([
				...(facets?.skills ?? []),
				...criteria.skills
			])
		].toSorted((left, right) => left.localeCompare(right))
	);

	const toggleSkill = (skill: string, checked: boolean) => {
		selectedSkills = checked
			? [...new Set([...selectedSkills, skill])]
			: selectedSkills.filter((item) => item !== skill);
	};
</script>

<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">
	<Field.Field>
		<Field.FieldLabel for={`${idPrefix}-program`}>Program (optional)</Field.FieldLabel>
		<Select.Root
			type="single"
			name="program"
			bind:value={program}
			items={programOptions}
		>
			<Select.Trigger id={`${idPrefix}-program`} class="h-10 w-full justify-between">
				<Select.Value placeholder="All programs" />
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each programOptions as option (option.value)}
						<Select.Item value={option.value} label={option.label}>
							{option.label}
						</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>
	</Field.Field>

	<Field.Field>
		<Field.FieldLabel for={`${idPrefix}-industry`}>Industry (optional)</Field.FieldLabel>
		<Select.Root
			type="single"
			name="industry"
			bind:value={industry}
			items={industryOptions}
		>
			<Select.Trigger id={`${idPrefix}-industry`} class="h-10 w-full justify-between">
				<Select.Value placeholder="All industries" />
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each industryOptions as option (option.value)}
						<Select.Item value={option.value} label={option.label}>
							{option.label}
						</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>
	</Field.Field>

	<Field.Field>
		<Field.FieldLabel for={`${idPrefix}-allowance`}>Allowance (optional)</Field.FieldLabel>
		<Select.Root
			type="single"
			name="allowance"
			bind:value={allowance}
			items={[...allowanceOptions]}
		>
			<Select.Trigger id={`${idPrefix}-allowance`} class="h-10 w-full justify-between">
				<Select.Value placeholder="All allowances" />
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each allowanceOptions as option (option.value)}
						<Select.Item value={option.value} label={option.label}>
							{option.label}
						</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>
	</Field.Field>

	<Field.Field>
		<Field.FieldLabel for={`${idPrefix}-schedule`}>Schedule (optional)</Field.FieldLabel>
		<Select.Root
			type="single"
			name="schedule"
			bind:value={schedule}
			items={[...scheduleOptions]}
		>
			<Select.Trigger id={`${idPrefix}-schedule`} class="h-10 w-full justify-between">
				<Select.Value placeholder="Any schedule" />
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each scheduleOptions as option (option.value)}
						<Select.Item value={option.value} label={option.label}>
							{option.label}
						</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>
	</Field.Field>

	<Field.Field>
		<Field.FieldLabel for={`${idPrefix}-closing`}>Closing period (optional)</Field.FieldLabel>
		<Select.Root
			type="single"
			name="closing"
			bind:value={closing}
			items={[...closingOptions]}
		>
			<Select.Trigger id={`${idPrefix}-closing`} class="h-10 w-full justify-between">
				<Select.Value placeholder="Any closing date" />
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each closingOptions as option (option.value)}
						<Select.Item value={option.value} label={option.label}>
							{option.label}
						</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>
	</Field.Field>

	<Field.Field>
		<Field.FieldLabel for={`${idPrefix}-eligibility`}>Eligibility (optional)</Field.FieldLabel>
		<Select.Root
			type="single"
			name="eligibility"
			bind:value={eligibility}
			items={[...eligibilityOptions]}
		>
			<Select.Trigger id={`${idPrefix}-eligibility`} class="h-10 w-full justify-between">
				<Select.Value placeholder="All internships" />
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each eligibilityOptions as option (option.value)}
						<Select.Item value={option.value} label={option.label}>
							{option.label}
						</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>
	</Field.Field>

	<Field.Field>
		<Field.FieldLabel for={`${idPrefix}-start-from`}>Expected start from (optional)</Field.FieldLabel>
		<Input id={`${idPrefix}-start-from`} type="date" name="startFrom" bind:value={startFrom} class="h-10" />
	</Field.Field>

	<Field.Field>
		<Field.FieldLabel for={`${idPrefix}-start-to`}>Expected start to (optional)</Field.FieldLabel>
		<Input id={`${idPrefix}-start-to`} type="date" name="startTo" bind:value={startTo} class="h-10" />
	</Field.Field>

	{#if includeSort}
		<Field.Field>
			<Field.FieldLabel for={`${idPrefix}-sort`}>Sort by (optional)</Field.FieldLabel>
			<Select.Root
				type="single"
				name="sort"
				bind:value={sort}
				items={[...sortOptions]}
			>
				<Select.Trigger id={`${idPrefix}-sort`} class="h-10 w-full justify-between">
					<Select.Value placeholder="Best match" />
				</Select.Trigger>
				<Select.Content>
					<Select.Group>
						{#each sortOptions as option (option.value)}
							<Select.Item value={option.value} label={option.label}>
								{option.label}
							</Select.Item>
						{/each}
					</Select.Group>
				</Select.Content>
			</Select.Root>
		</Field.Field>
	{/if}

	<Field.FieldSet class="sm:col-span-2">
		<Field.FieldLegend variant="label">Skills (optional)</Field.FieldLegend>
		<Field.FieldDescription>
			Select one or more skills. A posting matches when it lists any selected skill.
		</Field.FieldDescription>
		{#if skillOptions.length > 0}
			<Field.FieldGroup class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
				{#each skillOptions as skill, index (skill)}
					<Field.Field orientation="horizontal" class="gap-2">
						<Checkbox
							id={`${idPrefix}-skill-${index}`}
							name="skills"
							value={skill}
							checked={selectedSkills.includes(skill)}
							onCheckedChange={(checked) => toggleSkill(skill, Boolean(checked))}
						/>
						<Field.FieldLabel for={`${idPrefix}-skill-${index}`} class="font-normal">
							{skill}
						</Field.FieldLabel>
					</Field.Field>
				{/each}
			</Field.FieldGroup>
		{:else}
			<p class="text-sm text-muted-foreground">No skills are listed for the current postings.</p>
		{/if}
	</Field.FieldSet>
</Field.FieldGroup>
