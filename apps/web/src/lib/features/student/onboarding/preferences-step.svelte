<script lang="ts">
	import { untrack } from "svelte";
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
	import Location01Icon from "@hugeicons/core-free-icons/Location01Icon";
	import PlusSignIcon from "@hugeicons/core-free-icons/PlusSignIcon";
	import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
	import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
	import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { jobMatchingSkillsForPrograms } from "@catalyst-v2/core/internships-client";
	import type { StudentProfileView } from "@catalyst-v2/core/students";

	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import FormField from "#lib/components/shared/form-field.svelte";
	import * as InputGroup from "#lib/components/ui/input-group/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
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
	let showCatalog = $state(false);

	const active = $derived(form?.intent === "preferences" ? form : undefined);
	const error = $derived(active?.error);
	const fieldErrors = $derived(active?.fieldErrors ?? {});

	const locationExamples = [
		"Caloocan City",
		"Quezon City",
		"Manila",
		"Bocaue",
		"Pasig",
	] as const;

	const focusRing =
		"outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

	const selectedSet = $derived(new Set(selected));

	const catalogBySlug = $derived(
		new Map(profile.catalog.map((skill) => [skill.slug, skill]))
	);

	const selectedSkills = $derived(
		selected.flatMap((slug) => {
			const skill = catalogBySlug.get(slug);

			return skill === undefined ? [] : [skill];
		})
	);

	const locationEntries = $derived(
		preferredLocations
			.split(",")
			.map((value) => value.trim())
			.filter((value) => value.length > 0)
	);

	const suggestedSkillSlugs = $derived(
		new Set(
			jobMatchingSkillsForPrograms(
				profile.programAbbreviation === null
					? []
					: [profile.programAbbreviation.toLowerCase()]
			)
		)
	);

	const suggestedSkills = $derived.by(() => {
		const pool = profile.catalog
			.filter((skill) => !selectedSet.has(skill.slug))
			.toSorted(
				(left, right) =>
					Number(suggestedSkillSlugs.has(right.slug)) -
					Number(suggestedSkillSlugs.has(left.slug))
			);

		const matched = pool.filter((skill) => suggestedSkillSlugs.has(skill.slug));

		return (matched.length > 0 ? matched : pool).slice(0, 10);
	});

	const query = $derived(search.trim().toLowerCase());

	const filteredCatalog = $derived(
		query.length === 0
			? profile.catalog
			: profile.catalog.filter(
					(skill) =>
						skill.name.toLowerCase().includes(query) ||
						skill.slug.toLowerCase().includes(query)
				)
	);

	const catalogVisible = $derived(showCatalog || query.length > 0);

	const addSkill = (slug: string) => {
		if (!selected.includes(slug)) {
			selected = [...selected, slug];
		}
	};

	const removeSkill = (slug: string) => {
		selected = selected.filter((item) => item !== slug);
	};

	const toggleSkill = (slug: string) => {
		selected = selected.includes(slug)
			? selected.filter((item) => item !== slug)
			: [...selected, slug];
	};

	const hasLocation = (place: string) =>
		locationEntries.some((entry) => entry.toLowerCase() === place.toLowerCase());

	const toggleLocation = (place: string) => {
		const next = hasLocation(place)
			? locationEntries.filter((entry) => entry.toLowerCase() !== place.toLowerCase())
			: [...locationEntries, place];

		preferredLocations = next.join(", ");
	};
</script>

<section
	class="rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-6"
	aria-labelledby="step-title"
>
	<div class="flex flex-col gap-4">
		<div class="flex flex-col gap-1">
			<h2 id="step-title" class="text-lg font-semibold">Internship preferences</h2>
			<p class="text-sm text-muted-foreground">
				Pick the skills you can offer and where you would like to be placed. Both are
				optional, and you can change them later in My profile.
			</p>
		</div>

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
			class="flex flex-col gap-4"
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

			<div class="flex flex-col gap-3 border-t border-border pt-4">
				<h3 class="text-sm font-semibold">Where do you want to be assigned?</h3>
				<FormField
					error={fieldErrors["preferredLocations"]}
					hint="Separate cities or municipalities with commas."
					id="onboarding-locations"
					label="Preferred locations"
					optional
				>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<InputGroup.Root class="h-11">
							<InputGroup.Addon>
								<HugeiconsIcon
									icon={Location01Icon}
									class="size-4 text-muted-foreground"
									aria-hidden="true"
								/>
							</InputGroup.Addon>
							<InputGroup.Input
								{id}
								name="preferredLocations"
								type="text"
								class="h-11"
								maxlength={300}
								autocomplete="off"
								placeholder="Caloocan City, Quezon City"
								bind:value={preferredLocations}
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							/>
						</InputGroup.Root>
					{/snippet}
				</FormField>
				<div class="flex flex-wrap gap-1.5">
					{#each locationExamples as place (place)}
						<Button
							variant="ghost"
							type="button"
							aria-pressed={hasLocation(place)}
							onclick={() => toggleLocation(place)}
							class="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm {focusRing} motion-safe:transition-colors {hasLocation(
								place
							)
								? 'border-state-info-ink bg-state-info-soft font-medium text-foreground'
								: 'border-border bg-background text-foreground hover:bg-muted'}"
						>
							{#if hasLocation(place)}
								<HugeiconsIcon
									icon={Tick02Icon}
									class="size-3.5 text-state-info-ink"
									aria-hidden="true"
								/>
							{/if}
							{place}
						</Button>
					{/each}
				</div>
			</div>

			<div class="flex flex-col gap-3 border-t border-border pt-4">
				<div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
					<h3 class="text-sm font-semibold">Skills you already have</h3>
					<p class="text-xs text-muted-foreground tabular-nums">
						{selectedSkills.length}
						{selectedSkills.length === 1 ? "skill" : "skills"} selected
					</p>
				</div>
				{#if fieldErrors["skills"]}
					<p class="text-sm text-destructive" role="alert">{fieldErrors["skills"]}</p>
				{/if}
				{#if selectedSkills.length === 0}
					<p
						class="rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground"
					>
						No skills yet. Tap a suggestion or search the list below.
					</p>
				{:else}
					<ul class="flex flex-wrap gap-1.5" aria-label="Selected skills">
						{#each selectedSkills as skill (skill.slug)}
							<li>
								<Button
									variant="ghost"
									type="button"
									aria-label={`Remove ${skill.name}`}
									onclick={() => removeSkill(skill.slug)}
									class="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-state-info-ink bg-state-info-soft px-3 text-sm font-medium text-foreground {focusRing} motion-safe:transition-colors hover:bg-state-info-soft/70"
								>
									{skill.name}
									<HugeiconsIcon
										icon={Cancel01Icon}
										class="size-3.5 text-muted-foreground"
										aria-hidden="true"
									/>
								</Button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<div class="flex flex-col gap-3 border-t border-border pt-4">
				<div class="flex items-center gap-1.5">
					<HugeiconsIcon
						icon={SparklesIcon}
						class="size-4 shrink-0 text-state-info-ink"
						aria-hidden="true"
					/>
					<h3 class="text-sm font-semibold">
						Suggested for {profile.programAbbreviation ?? "you"}
					</h3>
				</div>
				{#if suggestedSkills.length === 0}
					<p class="text-sm text-muted-foreground">
						{selectedSkills.length === profile.catalog.length && profile.catalog.length > 0
							? "All catalog skills are selected."
							: "No more suggestions right now. Search the full list below."}
					</p>
				{:else}
					<ul class="flex flex-wrap gap-1.5" aria-label="Suggested skills">
						{#each suggestedSkills as skill (skill.slug)}
							<li>
								<Button
									variant="ghost"
									type="button"
									aria-pressed={selectedSet.has(skill.slug)}
									onclick={() => addSkill(skill.slug)}
									class="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm {focusRing} motion-safe:transition-colors {selectedSet.has(
										skill.slug
									)
										? 'border-state-info-ink bg-state-info-soft font-medium text-foreground'
										: 'border-border bg-background text-foreground hover:bg-muted'}"
								>
									{#if selectedSet.has(skill.slug)}
										<HugeiconsIcon
											icon={Tick02Icon}
											class="size-3.5 text-state-info-ink"
											aria-hidden="true"
										/>
									{/if}
									{skill.name}
								</Button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<div class="flex flex-col gap-3 border-t border-border pt-4">
				<h3 class="text-sm font-semibold">Find more skills</h3>
				<FormField id="onboarding-skill-search" label="Search skills" optional>
					{#snippet children({ ariaInvalid, describedBy, id })}
						<InputGroup.Root class="h-11">
							<InputGroup.Addon>
								<HugeiconsIcon
									icon={Search01Icon}
									class="size-4 text-muted-foreground"
									aria-hidden="true"
								/>
							</InputGroup.Addon>
							<InputGroup.Input
								{id}
								type="search"
								class="h-11"
								autocomplete="off"
								placeholder="Try data, network or design"
								bind:value={search}
								aria-invalid={ariaInvalid}
								aria-describedby={describedBy}
							/>
						</InputGroup.Root>
					{/snippet}
				</FormField>
				{#if catalogVisible}
					<p class="text-xs text-muted-foreground tabular-nums">
						Showing {filteredCatalog.length} of {profile.catalog.length} skills
					</p>
					<div class="overflow-hidden rounded-lg border border-border">
						{#if filteredCatalog.length === 0}
							<p class="px-3 py-4 text-sm text-muted-foreground">
								No skill matches "{search.trim()}". Try a shorter word.
							</p>
						{:else}
							<ul
								class="max-h-[220px] divide-y divide-border overflow-y-auto"
								aria-label="Skill catalog"
							>
								{#each filteredCatalog as skill (skill.slug)}
									<li>
										<Button
											variant="ghost"
											type="button"
											aria-pressed={selectedSet.has(skill.slug)}
											onclick={() => toggleSkill(skill.slug)}
											class="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm {focusRing} motion-safe:transition-colors {selectedSet.has(
												skill.slug
											)
												? 'bg-state-info-soft font-medium text-foreground'
												: 'bg-background text-foreground hover:bg-muted'}"
										>
											<span class="min-w-0 break-words">{skill.name}</span>
											{#if selectedSet.has(skill.slug)}
												<HugeiconsIcon
													icon={Tick02Icon}
													class="size-4 shrink-0 text-state-info-ink"
													aria-hidden="true"
												/>
											{:else}
												<HugeiconsIcon
													icon={PlusSignIcon}
													class="size-4 shrink-0 text-muted-foreground"
													aria-hidden="true"
												/>
											{/if}
										</Button>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{:else}
					<Button
						variant="outline"
						type="button"
						class="min-h-11 w-full justify-start"
						onclick={() => (showCatalog = true)}
					>
						<HugeiconsIcon icon={Search01Icon} class="size-4" aria-hidden="true" />
						Browse all {profile.catalog.length} skills
					</Button>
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
						Save and continue
						<HugeiconsIcon icon={ArrowRight01Icon} data-icon="inline-end" aria-hidden="true" />
					{/if}
				</Button>
			</div>
		</form>
	</div>
</section>