<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import SaveIcon from "@hugeicons/core-free-icons/SaveIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { jobMatchingSkillsForPrograms } from "@catalyst-v2/core/internships-client";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { settle } from "#lib/settle.ts";
	import type { ProfileActionData } from "#lib/features/student/account/profile/types.ts";

	interface Props {
		form: ProfileActionData | undefined;
		profile: StudentProfileView;
	}

	let { form, profile }: Props = $props();

	let busy = $state(false);
	let selected = $state(untrack(() => profile.selectedSkills.map((skill) => skill.slug)));
	let preferredLocations = $state(untrack(() => profile.preferredLocations ?? ""));
	let search = $state("");

	const active = $derived(
		form?.intent === "preferences" ? form : undefined
	);

	const error = $derived(active?.error);
	const fieldErrors = $derived(active?.fieldErrors ?? {});

	const selectedSkills = $derived(
		profile.catalog.filter((skill) => selected.includes(skill.slug))
	);

	const query = $derived(search.trim().toLowerCase());

	const suggestedSkillSlugs = $derived(
		new Set(
			jobMatchingSkillsForPrograms(
				profile.programAbbreviation === null
					? []
					: [profile.programAbbreviation.toLowerCase()]
			)
		)
	);

	const suggestions = $derived(
		profile.catalog
			.filter((skill) => {
				if (selected.includes(skill.slug)) {
					return false;
				}

				if (query.length === 0) {
					return true;
				}

				return (
					skill.name.toLowerCase().includes(query) ||
					skill.slug.toLowerCase().includes(query)
				);
			})
			.toSorted(
				(left, right) =>
					Number(suggestedSkillSlugs.has(right.slug)) -
					Number(suggestedSkillSlugs.has(left.slug))
			)
	);

	const addSkill = (slug: string) => {
		if (!selected.includes(slug)) {
			selected = [...selected, slug];
		}
	};

	const removeSkill = (slug: string) => {
		selected = selected.filter((item) => item !== slug);
	};
</script>

<Card.Root>
	<Card.Header>
		<Card.Title class="text-base">Internship preferences</Card.Title>
		<Card.Description>
			Choose skills from the active catalog and add preferred locations. Both are optional,
			and you can change them later from My profile.
		</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-5">
		{#if error}
			<Alert.Root variant="destructive">
				<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
				<Alert.Title>Preferences not saved</Alert.Title>
				<Alert.Description>{error}</Alert.Description>
			</Alert.Root>
		{/if}

		<form
			novalidate
			method="POST"
			action="?step=preferences&/savePreferences"
			class="flex flex-col gap-6"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					const outcome = await settle(() => update({ reset: false }));
					busy = false;
					if (!outcome.ok) {
						throw outcome.error;
					}
				};
			}}
		>
			{#each selected as slug (slug)}
				<input type="hidden" name="skills" value={slug} />
			{/each}

			<FormField
				error={fieldErrors["preferredLocations"]}
				hint="Separate cities or municipalities with commas. Up to 300 characters."
				id="onboarding-locations"
				label="Preferred locations"
				optional
			>
				{#snippet children({ ariaInvalid, describedBy, id })}
					<Textarea
						{id}
						name="preferredLocations"
						rows={2}
						maxlength={300}
						bind:value={preferredLocations}
						placeholder="For example: Bocaue, Bulacan"
						aria-invalid={ariaInvalid}
						aria-describedby={describedBy}
					/>
				{/snippet}
			</FormField>

			<div class="flex flex-col gap-4 border-t border-border pt-4">
				<div>
					<h3 class="text-sm font-semibold">Selected skills</h3>
					<p class="mt-1 text-sm text-muted-foreground">
						{selectedSkills.length}
						{selectedSkills.length === 1 ? "skill" : "skills"} selected. Review this list
						before continuing.
					</p>
				</div>
				{#if fieldErrors["skills"]}
					<p class="text-sm text-destructive" role="alert">{fieldErrors["skills"]}</p>
				{/if}
				{#if selectedSkills.length === 0}
					<p
						class="rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground"
					>
						No skills selected yet. Search below and check a skill to add it.
					</p>
				{:else}
					<ul class="flex flex-col gap-2">
						{#each selectedSkills as skill (skill.slug)}
							<li
								class="flex items-center gap-2 rounded-lg border border-state-info-ink bg-state-info-soft px-3 py-2"
							>
								<Checkbox
									id={`onboarding-selected-${skill.slug}`}
									checked={true}
									onCheckedChange={() => removeSkill(skill.slug)}
								/>
								<Field.FieldLabel
									for={`onboarding-selected-${skill.slug}`}
									class="font-normal"
								>
									{skill.name}
								</Field.FieldLabel>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<div class="flex flex-col gap-3 border-t border-border pt-4">
				<div>
					<h3 class="text-sm font-semibold">Search the skills catalog</h3>
					<p class="mt-1 text-sm text-muted-foreground">
						Suggestions come from active catalog skills that are not selected yet and match
						your search text. Skills for your program and general work skills appear first.
						Check a suggestion to move it into selected skills.
					</p>
				</div>
				<FormField
					hint="This search filters the list on this page and is not saved."
					id="onboarding-skill-search"
					label="Search skills"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<Input
							{id}
							type="search"
							bind:value={search}
							placeholder="For example: data"
							aria-invalid={ariaInvalid}
							aria-describedby={describedBy}
						/>
					{/snippet}
				</FormField>
				{#if suggestions.length === 0}
					<p class="rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
						{query.length === 0
							? "All active catalog skills are selected."
							: "No unselected catalog skill matches that search."}
					</p>
				{:else}
					<ul class="grid gap-2 sm:grid-cols-2">
						{#each suggestions as skill (skill.slug)}
							<li
								class="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 transition-colors hover:bg-muted/50"
							>
								<Checkbox
									id={`onboarding-suggested-${skill.slug}`}
									checked={false}
									onCheckedChange={(checked) => {
										if (checked) {
											addSkill(skill.slug);
										}
									}}
								/>
								<Field.FieldLabel
									for={`onboarding-suggested-${skill.slug}`}
									class="font-normal"
								>
									{skill.name}
								</Field.FieldLabel>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<div class="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
				<Button href="/student/onboarding?step=personal" variant="outline" class="min-h-11">
					<HugeiconsIcon icon={ArrowLeft01Icon} data-icon="inline-start" aria-hidden="true" />
					Back
				</Button>
				<Button type="submit" class="min-h-11" disabled={busy} aria-busy={busy}>
					{#if busy}
						<Spinner data-icon="inline-start" />
						Saving preferences…
					{:else}
						<HugeiconsIcon icon={SaveIcon} data-icon="inline-start" aria-hidden="true" />
						Save and continue
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
					{/if}
				</Button>
			</div>
		</form>
	</Card.Content>
</Card.Root>
